# Vercel deployment

The root project is configured for the Next.js server runtime. The dynamic handlers under `src/app/api/` cannot be built as a static export.

## Import and build

1. In Vercel, choose **Add New → Project** and import `Mr-Coder-2707/Frontend-Final-lock`.
2. Keep the project root at the repository root and select the **Next.js** framework preset.
3. Use Node.js 24 or newer.
4. Configure:
   - Install command: `pnpm install --frozen-lockfile`
   - Build command: `pnpm build`
   - Output directory: leave unset so Vercel uses Next.js output.
5. Add `LOCAL_BACKEND_ENABLED=1` to Production, Preview, and Development environments before building. This prevents the project config from selecting static export.
6. Deploy only when ready. This work has not deployed the project.

## Environment variables

`NEXT_PUBLIC_*` values are compiled into the browser bundle at build time. Changes require a new build.

| Variable | Required for | Scope | Value |
| --- | --- | --- | --- |
| `LOCAL_BACKEND_ENABLED` | Vercel server build | Build time, non-secret | `1` in each Vercel environment |
| `NEXT_PUBLIC_SITE_URL` | Canonical and social metadata | Public, build time | `https://carbona.me` in Production |
| `NEXT_PUBLIC_API_BASE_URL` | Live operational data from a compatible external API | Public, build time | Leave blank for showcase; otherwise provide the API origin |
| `NEXT_PUBLIC_AI_API_BASE_URL` | Live chat and AI requests through a compatible external service | Public, build time | Leave blank until the AI service is available |
| `DATABASE_URL` | Local Prisma API handlers | Server runtime, sensitive connection string | Not needed for the showcase. Do not use the example SQLite path on Vercel; production database support is not implemented |
| `AUTH_SECRET` | Signed sessions for local API handlers | Server runtime, secret | Not needed for the showcase. Supply manually only after durable production auth is implemented; use a random value of at least 32 characters |
| `GEMINI_API_KEY` | Bundled server-side Gemini integration | Server runtime, secret | Supply manually only if enabling this integration |
| `GEMINI_MODEL` | Gemini model selection | Server runtime, non-secret | Optional; defaults to `gemini-2.5-flash` |
| `GEMINI_TEMPERATURE` | Gemini sampling | Server runtime, non-secret | Optional; defaults to `0.2` |
| `GEMINI_MAX_OUTPUT_TOKENS` | Gemini response limit | Server runtime, non-secret | Optional; defaults to `1024` |

Vercel supplies `VERCEL_PROJECT_PRODUCTION_URL` automatically. Set `NEXT_PUBLIC_SITE_URL=https://carbona.me` explicitly for Production to ensure stable canonical and Open Graph URLs.

The browser-only showcase does not require the external API URLs or a Gemini key. Its figures are illustrative. It does not submit files to a service, save workspace edits to a server, run live AI requests, or process payments. Server-only values must never use the `NEXT_PUBLIC_` prefix.

### Database and API limitation

The current Prisma schema uses SQLite. Vercel serverless filesystems are not durable storage, and the local `DATABASE_URL=file:../db/custom.db` example must not be used in Production. Production login, registration, and session lookup currently return a service-unavailable response so they cannot claim durable account storage. Setting `DATABASE_URL` and `AUTH_SECRET` alone does not make user accounts, reports, or operational data production-ready. Add and validate a durable database and production auth setup before enabling those operations for real users. Until then, visitors can explore the read-only preview; browser-local file preview/download and local appearance/language controls remain available.

## Add the custom domain

1. Open the Vercel project and go to **Settings → Domains**.
2. Add `carbona.me`.
3. Follow Vercel's domain-verification and DNS instructions yourself.
4. Set `NEXT_PUBLIC_SITE_URL=https://carbona.me` in the Production environment and trigger a new deployment.

No DNS records or Vercel account settings have been changed by this work.

## External services and remaining production work

- When a compatible CARBONA API is deployed, set `NEXT_PUBLIC_API_BASE_URL` to its HTTPS origin and configure CORS for `https://carbona.me` and required Vercel preview origins.
- When a compatible AI service is available, set `NEXT_PUBLIC_AI_API_BASE_URL`. If using the bundled Gemini handler instead, store `GEMINI_API_KEY` as a server-only Vercel secret.
- The separate FastAPI project in `backend/carbon-agent-backend/` is not started by the root app and must be deployed/configured independently. Its `.env.example` lists its required names and placeholders. Supabase URL and publishable key values are public configuration that must be supplied for the intended project; provider secrets must remain server-only.
- Persistent file storage, a production database/auth setup, live production telemetry, and real payment processing still need compatible backend/provider services. Subscription checkout is disabled until a secure billing provider is connected; the interface does not collect card details or activate a plan.

## Verify before promoting a deployment

Check the production and preview URLs, browser console, API connectivity, Arabic/English direction changes, responsive layouts, and file-preview behavior. Use **Explore Platform** to open the no-account showcase. Service-backed actions remain unavailable until their integrations are configured.
