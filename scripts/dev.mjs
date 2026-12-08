import { spawn } from "node:child_process";
import { config } from "dotenv";

config({ path: ".env.local", override: true });

const requiredVariables = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "ANTHROPIC_API_KEY"
];
const missingVariables = requiredVariables.filter((name) => !process.env[name]);

if (missingVariables.length > 0) {
  console.error(`Missing required variables in .env.local: ${missingVariables.join(", ")}`);
  process.exit(1);
}

const port = process.env.PORT || "3000";
const vercel = spawn("npx", ["--yes", "vercel", "dev", "--listen", port, "--yes"], {
  env: process.env,
  stdio: "inherit"
});

vercel.on("error", (error) => {
  console.error("Could not start the Vercel CLI:", error.message);
  process.exitCode = 1;
});

vercel.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => vercel.kill(signal));
}