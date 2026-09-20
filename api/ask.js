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
    return res.status(401).json({ error: "Session invalid or expired." });
  }

  if (!verified || !verified.sub) {
    return res.status(401).json({ error: "Session invalid." });
  }

  // ---- 2. Validate the request body ----
  const { question } = req.body || {};
  if (!question || typeof question !== "string" || question.length > 2000) {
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
        messages: [{ role: "user", content: question }]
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
