# Andrea Foppiani AI

A small authenticated AI Q&A application hosted at [ai.andreafoppiani.com](https://ai.andreafoppiani.com). It is a learning and personal-project foundation for exploring a secure browser-to-AI request flow.

## Goals and current scope

- Provide general-purpose AI question and answer, not answers grounded in Andrea's profile or private documents.
- Require users to sign in with Clerk before asking questions.
- Keep Clerk's secret key and Anthropic API key on the server.
- Verify each request and validate its question before calling Anthropic.
- Keep the initial application small and easy to understand.

Currently, each question is sent to Anthropic as a standalone prompt and the answer is displayed in the browser. The app does not have a personal knowledge base, conversation history, saved data, or streaming responses. See [the architecture guide](docs/architecture.md) for the request flow, boundaries, and current design decisions.

## Production sign-in

The production app uses Clerk email verification codes. Sign-up is restricted, so users must be invited through the Clerk Production instance. Google and GitHub sign-in are currently disabled. Local development uses the separate Clerk development instance and may have different sign-in settings.

## Requirements

- Node.js 18 or later
- A Clerk application
- An Anthropic API key
- Vercel CLI for local development and deployment

## Local development

1. Install the project dependencies:

   ```sh
   npm install
   ```

2. Copy `env.example` to `.env.local` and fill in the server-side keys:

   ```sh
   cp env.example .env.local
   ```

   Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `ANTHROPIC_API_KEY` in `.env.local`. Use the development Clerk key pair locally. Do not commit this file.

3. Start the local development server:

   ```sh
   npm run dev
   ```

   This command loads `.env.local` into the Vercel CLI process so the `/api/ask` function receives its server-side keys. Open the local URL printed by the CLI. Opening `index.html` directly will not provide the API route.

## Deploying to Vercel

1. Import the GitHub repository into Vercel.
2. Add `ai.andreafoppiani.com` under the Vercel project's **Settings → Domains**, then create the DNS record Vercel requests for that hostname. This is separate from the portfolio site at `andreafoppiani.com`.
3. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` to the production Clerk publishable key (`pk_live_...`) in Vercel's Production environment.
4. Set `CLERK_SECRET_KEY` to the matching production secret key (`sk_live_...`) from the same Clerk instance, and set `ANTHROPIC_API_KEY` in the Production environment.
5. Configure the Clerk Production instance for email-code sign-in, restricted sign-up/invitations, and the `ai.andreafoppiani.com` app and redirect URLs. Social sign-in providers are currently disabled.
6. Deploy or redeploy after changing environment variables, then sign in with an invited email and test a question. The config endpoint refuses to initialize production with a test Clerk publishable key.

Never put `CLERK_SECRET_KEY` or `ANTHROPIC_API_KEY` in frontend code or commit them to Git. The publishable Clerk key is public, but should be configured separately for development and production. A missing or mismatched production secret key prevents the API from verifying Clerk sessions.

## Project files

- `index.html` — sign-in UI and question/answer interface
- `api/ask.js` — authenticated serverless Q&A endpoint
- `api/config.js` — returns the environment-specific Clerk publishable key to the frontend
- `scripts/dev.mjs` — local launcher that loads and checks server environment variables before starting Vercel
- `env.example` — names of required local environment variables; it contains placeholders only
- `docs/architecture.md` — architecture, request flow, security notes, and future decision points