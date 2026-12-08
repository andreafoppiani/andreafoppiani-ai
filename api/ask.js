import { verifyToken } from "@clerk/backend";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // ---- 1. Verify the Clerk session token ----
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Not signed in." });
  }

  let verified;
  try {
    verified = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const clerkReason = err && typeof err.reason === "string" ? err.reason : "";
    const reason = /^[a-z0-9-]+$/.test(clerkReason)
      ? clerkReason
      : /expir/i.test(message)
        ? "expired-token"
        : /secretkey/i.test(message)
          ? "missing-secret-configuration"
          : /secret|key|signature/i.test(message)
            ? "secret-or-signature"
            : "unclassified-verification-error";
    console.error("Clerk token verification failed:", reason, {
      secretKeyConfigured: Boolean(process.env.CLERK_SECRET_KEY),
      jwtKeyConfigured: Boolean(process.env.CLERK_JWT_KEY)
    });
    return res.status(401).json({ error: "Session invalid or expired." });
  }

  if (!verified || !verified.sub) {
    return res.status(401).json({ error: "Session invalid." });
  }

  // ---- 2. Validate the request body ----
  const { question } = req.body || {};
  const normalizedQuestion = typeof question === "string" ? question.trim() : "";
  if (!normalizedQuestion || normalizedQuestion.length > 2000) {
    return res.status(400).json({ error: "Please provide a valid question." });
  }

  // ---- 3. Call the Claude API ----
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: "You are a helpful general-purpose AI assistant. Answer clearly and accurately. Ask a clarifying question when needed, and be transparent when you are uncertain or lack current information.",
        messages: [{ role: "user", content: normalizedQuestion }]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Anthropic API error:", errText);
      return res.status(502).json({ error: "The AI service failed to respond." });
    }

    const data = await response.json();
    const textBlock = data.content.find((block) => block.type === "text");
    const answer = textBlock ? textBlock.text : "No answer returned.";

    return res.status(200).json({ answer });
  } catch (err) {
    console.error("Server error:", err);
    return res.status(500).json({ error: "Something went wrong on our end." });
  }
}
