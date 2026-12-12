# Architecture and Project Goals

## Purpose

Andrea Foppiani AI is a small authenticated, general-purpose Q&A web application hosted at `ai.andreafoppiani.com`. It sends a user's standalone question to Anthropic and displays the generated answer. It is not currently intended to answer from Andrea's profile or private documents.

The design favors a minimal static frontend and one serverless API route. This makes the end-to-end flow easy to understand and leaves room to add capabilities only when there is a concrete need.

## Current goals

- Authenticate users through Clerk before showing the question interface.
- Use email verification codes with restricted, invitation-based sign-up in the production Clerk instance. Google and GitHub sign-in are currently disabled.
- Verify the caller's Clerk session on the server for every AI request.
- Keep Anthropic credentials and Clerk secret credentials server-side.
- Validate the incoming question and return a simple answer or an actionable error.
- Keep the application deployable as a small Vercel project.
- Be transparent when an answer is uncertain or the model lacks current information.

## Out of scope today

These are not implemented and should not be assumed when using the app:

- Personal or company document retrieval (RAG), embeddings, or a vector database.
- Conversation history, user profiles in an application database, or saved answers.
- Streaming output, file uploads, or multiple model/provider selection.
- Per-user quotas, rate limiting, billing, or an administrative interface.
- A system prompt or retrieval layer that grounds answers in Andrea's biography or private material.

## Components

| Component | Responsibility |
| --- | --- |
| `index.html` | Renders sign-in and Q&A UI, loads Clerk JS, obtains the active session token, calls the API, and displays the response as text. |
| Clerk JS | Signs users in and provides the session token to the browser. The publishable key is public configuration, not a secret. |
| `api/ask.js` | Accepts `POST /api/ask`, verifies the Clerk token, validates the question, calls Anthropic, and returns JSON. |
| `api/config.js` | Returns the environment-specific Clerk publishable key to the frontend; refuses a test key in Vercel production. |
| Anthropic Messages API | Generates a general-purpose answer using the configured model and system instruction. |
| Vercel | Serves the static page and runs `api/ask.js` as a serverless function in deployment and local development. |

## Request flow

```mermaid
sequenceDiagram
    actor User
    participant Browser as index.html + Clerk JS
    participant API as POST /api/ask
    participant Clerk as Clerk token verification
    participant AI as Anthropic Messages API

    User->>Browser: Sign in
    Browser->>Clerk: Clerk JS manages sign-in
    Clerk-->>Browser: Authenticated session
    User->>Browser: Submit a question
    Browser->>Browser: Get session token
    Browser->>API: JSON question + Bearer token
    API->>Clerk: Verify session token
    Clerk-->>API: Verified claims / user subject
    API->>API: Validate question
    API->>AI: Send standalone user prompt
    AI-->>API: Generated text
    API-->>Browser: JSON answer
    Browser-->>User: Render answer as text
```

The browser uses `textContent` for the answer, so model output is displayed as text instead of being interpreted as HTML.

## API contract

### `POST /api/ask`

Request headers:

```http
Content-Type: application/json
Authorization: Bearer <Clerk session token>
```

Request body:

```json
{
  "question": "A question to send to the AI"
}
```

The handler trims the input, then requires a non-empty string no longer than 2,000 characters. It sends the normalized question as a standalone user prompt with a general-purpose assistant instruction. On success it returns:

```json
{
  "answer": "The generated answer"
}
```

Current error responses are `405` for methods other than POST, `401` for missing or invalid authentication, `400` for invalid question input, `502` when Anthropic returns a failed response, and `500` for an unexpected server error.

## Configuration and trust boundaries

| Variable / value | Where it belongs | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Local `.env.local` and Vercel environment variables | Public configuration returned by `/api/config`. Use a matching test key locally and live key in Vercel Production. |
| `CLERK_SECRET_KEY` | Local `.env.local` and Vercel environment variables | Secret. Used by the server to verify Clerk session tokens. In Vercel Production, it must be the live secret key paired with the production publishable key. Redeploy after adding or changing it. |
| `ANTHROPIC_API_KEY` | Local `.env.local` and Vercel environment variables | Secret. Used only by the API handler for provider requests. |

Never expose or commit `CLERK_SECRET_KEY` or `ANTHROPIC_API_KEY`. `.gitignore` excludes local environment files. `env.example` documents variable names with placeholders only.

## Local and production runtime

The project uses Node.js 18 or later and ES modules. Run `npm run dev` for local development. `scripts/dev.mjs` loads `.env.local`, checks that the Clerk and Anthropic server keys are present, and starts Vercel with those values in its process environment so the API routes can read them. Opening the HTML file directly only serves the UI and cannot run the serverless functions.

For deployment, Vercel serves the static frontend and API route at `https://ai.andreafoppiani.com`; the root domain remains the separate portfolio site. Configure the Vercel domain and environment variables, then configure the Clerk Production instance with the app domain and appropriate redirect URLs. Production sign-in uses email codes, with restricted sign-up managed through invitations. The current frontend loads Clerk JS from Clerk's frontend domain using the key returned by `/api/config`.

## Operational limitations to remember

- The endpoint has a character limit, but does not yet have rate limiting or per-user usage quotas. Authentication alone does not prevent an authenticated user from making repeated provider requests.
- The handler currently relies on Vercel-style parsed `req.body` and response objects.
- The Anthropic model identifier and maximum output token count are hardcoded in the handler.
- The frontend currently loads Clerk JS from the `@latest` version alias rather than a pinned version.
- Provider failures are logged server-side and returned to the browser as a generic error; provider response bodies should not be exposed to users.
- There are no automated tests or usage/latency monitoring configured in the project yet.

## Future decisions

Before adding features, decide what the app should become:

1. **General Q&A (current direction):** add rate limits, usage budgets, and abuse monitoring before opening access broadly.
2. **Personal profile assistant (possible future direction):** define which public information may be used, where the source of truth lives, and how updates are reviewed.
3. **Private knowledge assistant (possible future direction):** choose a data-ingestion process, access controls, retention policy, and retrieval architecture before uploading private documents.

Whichever direction is chosen, keep authorization and provider calls on the server, validate all inputs server-side, and document new data flows and retention behavior when they are introduced.