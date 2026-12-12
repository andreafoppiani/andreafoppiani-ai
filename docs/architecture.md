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
    participant Clerk as Clerk
    participant AI as Anthropic Messages API

    Browser->>API: GET /api/config
    API-->>Browser: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    User->>Browser: Sign in with invited email and verification code
    Browser->>Clerk: Clerk JS authenticates the user
    Clerk-->>Browser: Authenticated session
    User->>Browser: Submit a question
    Browser->>Clerk: Get session token
    Clerk-->>Browser: Signed session token
    Browser->>API: JSON question and Bearer token
    API->>API: Verify token with CLERK_SECRET_KEY
    API->>API: Check verified subject and validate question
    API->>AI: Send standalone user prompt
    AI-->>API: Generated text
    API-->>Browser: JSON answer
    Browser-->>User: Render answer as text
```

### Authentication and authorization steps

1. **Provisioning and sign-in:** In the Clerk Production instance, sign-up is restricted and users are invited. Production sign-in uses an email verification code; Google and GitHub sign-in are disabled. Clerk verifies the sign-in and creates a session. This controls who can obtain an account, but is not a role or permission system.
2. **Public Clerk configuration:** The browser requests `GET /api/config`, implemented by `api/config.js`. The handler returns `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` after checking its format and, when `VERCEL_ENV` is `production`, rejecting a test key. The key lets Clerk JS initialize the correct instance; it is public and does not grant access to `/api/ask`.
3. **Client-side UI:** In `index.html`, Clerk JS loads and exposes the signed-in session. The page shows the question interface when `window.Clerk.user` exists. This is a user-experience check only; a caller can bypass the page, so the API does not trust this browser state.
4. **Bearer token:** On submission, `index.html` calls `window.Clerk.session.getToken()` and sends the returned signed session token in the `Authorization: Bearer ...` header over HTTPS. The token is a credential: do not log it, put it in URLs, or persist it in application storage.
5. **Server verification:** `api/ask.js` accepts `POST /api/ask`, extracts the bearer token, and passes it to Clerk's `verifyToken()` with `CLERK_SECRET_KEY`. Clerk verifies the token signature and its validity claims, including expiration. The API rejects missing tokens, verification failures, and tokens without a verified `sub` claim. A client cannot establish identity merely by sending a user ID or setting browser state.
6. **Endpoint authorization:** The current authorization rule in `api/ask.js` is simply “has a valid Clerk session.” The handler does not check roles, organizations, user-specific entitlements, or ownership. All authenticated users have the same ability to submit questions; invitation-only sign-up is not a substitute for per-user authorization or usage controls.
7. **Question and provider call:** After authentication, `api/ask.js` trims the request's `question` into `normalizedQuestion` and validates it, then sends it to Anthropic with a server-controlled model, token limit, and system instruction. The browser cannot supply the provider key or override these server-side parameters.
8. **Answer rendering:** The API returns JSON and `index.html` writes the answer with `textContent`, so model output is displayed as text rather than interpreted as HTML.

The browser-to-app and app-to-provider connections use HTTPS. The app does not persist conversations or answers in an application database, but each submitted question is sent to Anthropic; provider handling and retention are governed by the configured Anthropic service and account terms.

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

| Variable / value | Where it belongs | Purpose and security role |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Local `.env.local` and Vercel environment variables | Public Clerk instance identifier returned by `/api/config`. It initializes Clerk JS but does not authenticate a request by itself. Use the matching test key locally and production key in Vercel. |
| `CLERK_SECRET_KEY` | Local `.env.local` and Vercel environment variables | Server-only secret passed to `verifyToken()`. It lets the backend verify Clerk-issued session tokens. In Vercel Production, it must belong to the same Clerk instance as the production publishable key. Keep it out of browser code and logs; redeploy after adding or changing it. |
| `CLERK_JWT_KEY` | Not required by the current request path | `api/ask.js` does not pass this variable to `verifyToken()`; it only logs whether it is present when token verification throws. Setting it does not change the current verification behavior. |
| `ANTHROPIC_API_KEY` | Local `.env.local` and Vercel environment variables | Server-only provider credential sent to Anthropic in the `x-api-key` header. It protects the app's provider account and must never reach the browser or be committed. |
| `VERCEL_ENV` | Set by Vercel | Deployment context used by `/api/config` to refuse a test Clerk publishable key in Production. It is configuration, not a credential. |
| `Authorization: Bearer <session token>` | Browser request to `POST /api/ask` | Per-request proof of the user's Clerk session. It is a bearer credential and must be sent only over HTTPS; the server verifies it rather than trusting client-supplied identity data. |

Never expose or commit `CLERK_SECRET_KEY` or `ANTHROPIC_API_KEY`. `.gitignore` excludes local environment files. `env.example` documents variable names with placeholders only.

### Confidentiality and integrity boundaries

- **Browser boundary:** The publishable key and the user's own session token are available to browser code. The key is intentionally public. The session token must be treated as sensitive because anyone holding it may act as that session until it expires or is revoked.
- **Server boundary:** `CLERK_SECRET_KEY` and `ANTHROPIC_API_KEY` stay in the Vercel function environment. Only the server uses them. Keep them scoped to the correct environment and limit dashboard access to trusted operators.
- **Identity integrity:** `verifyToken()` checks the Clerk token using the server-side secret key. The API uses the verified `sub` claim only to confirm that the token identifies a user; it does not currently use that subject for per-user authorization, audit records, or quotas.
- **Input and output integrity:** The API accepts only `POST`, trims the question, and requires a non-empty string of at most 2,000 characters. The prompt configuration is set server-side. The response is rendered as text, not HTML.
- **Logging:** Verification-failure logs record a reason and whether relevant environment variables are configured; they should not contain session tokens or secret values. Anthropic non-success responses are currently logged server-side, so keep provider logs access-controlled and avoid adding prompts, credentials, or tokens to log messages.
- **Limits:** HTTPS and token verification protect the request path, but the app currently has no rate limits, per-user quotas, roles, or usage budgets. A valid user can make repeated provider requests.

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