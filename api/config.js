export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!clerkPublishableKey || !/^pk_(test|live)_/.test(clerkPublishableKey)) {
    return res.status(503).json({ error: "Sign-in is not configured." });
  }

  if (process.env.VERCEL_ENV === "production" && !clerkPublishableKey.startsWith("pk_live_")) {
    return res.status(503).json({ error: "Production sign-in is not configured." });
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ clerkPublishableKey });
}