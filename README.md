# Andrea Foppiani AI

A small authenticated AI Q&A application hosted at andreafoppiani.com. It is a learning and personal-project foundation for exploring a secure browser-to-AI request flow.

## Goals and current scope

- Require users to sign in with Clerk before asking questions.
- Keep Clerk's secret key and Anthropic API key on the server.
- Verify each request and validate its question before calling Anthropic.
- Keep the initial application small and easy to understand.

Currently, each question is sent to Anthropic as a standalone prompt and the answer is displayed in the browser. The app does not have a personal knowledge base, conversation history, saved data, or streaming responses. See [the architecture guide](docs/architecture.md) for the request flow, boundaries, and current design decisions.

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

   Set `CLERK_SECRET_KEY` and `ANTHROPIC_API_KEY` in `.env.local`. Do not commit this file.

3. Install or run the Vercel CLI, then start the local development server:

   ```sh
   npx vercel dev
   ```

   Open the local URL printed by the CLI. The `/api/ask` function requires the Vercel development server; opening `index.html` directly will not provide the API route.

## Deploying to Vercel

1. Import the GitHub repository into Vercel.
2. Add `CLERK_SECRET_KEY` and `ANTHROPIC_API_KEY` to the project's Environment Variables for the environments you will use.
3. Configure the Clerk application with the deployed site's domain and authentication redirect URLs.
4. Replace the test Clerk publishable key in `index.html` with the production publishable key before using the production domain.
5. Deploy, then test sign-in and a question from the deployed site.

Never put `CLERK_SECRET_KEY` or `ANTHROPIC_API_KEY` in frontend code or commit them to Git. The publishable Clerk key is intended for frontend use; use the production key for the production deployment.

## Project files

- `index.html` — sign-in UI and question/answer interface
- `api/ask.js` — authenticated serverless Q&A endpoint
- `env.example` — names of required local environment variables; it contains placeholders only
- `docs/architecture.md` — architecture, request flow, security notes, and future decision points