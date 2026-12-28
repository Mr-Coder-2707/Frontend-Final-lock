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
5. Deploy only when ready. This work has not deployed the project.

## Environment variables

`NEXT_PUBLIC_*` values are compiled into the browser bundle at build time. Changes require a new build.

| Variable | Required for | Scope | Value |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical metadata and Auth callback origin | Public, build time | `http://localhost:3000` locally; `https://carbona.me` in Vercel Production |
| `NEXT_PUBLIC_API_BASE_URL` | Live operational data from a compatible external API | Public, build time | Leave blank for showcase; otherwise provide the API origin |
| `NEXT_PUBLIC_AI_API_BASE_URL` | Live chat and AI requests through a compatible external service | Public, build time | Leave blank until the AI service is available |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Auth | Public, build time | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Auth | Public, build time | Supabase publishable key |
| `DATABASE_URL` | Prisma runtime queries | Server runtime, secret connection string | Supabase PostgreSQL pooler URL; use the transaction pooler and `pgbouncer=true` |
| `DIRECT_URL` | Prisma migrations | Server-side build/CLI, secret connection string | Supabase direct PostgreSQL connection URL |
| `AUTH_SECRET` | Signed application sessions | Server runtime, secret | Generate a random value with at least 32 characters |
| `SUPABASE_SECRET_KEY` | Roll back failed Auth signup/profile creation and apply a verified password reset | Server runtime, secret | Existing Supabase secret/service-role key; never prefix with `NEXT_PUBLIC_` |
| `GEMINI_API_KEY` | Bundled server-side Gemini integration | Server runtime, secret | Supply manually only if enabling this integration |
| `GEMINI_MODEL` | Gemini model selection | Server runtime, non-secret | Optional; defaults to `gemini-2.5-flash` |
| `GEMINI_TEMPERATURE` | Gemini sampling | Server runtime, non-secret | Optional; defaults to `0.2` |
| `GEMINI_MAX_OUTPUT_TOKENS` | Gemini response limit | Server runtime, non-secret | Optional; defaults to `1024` |

Vercel supplies `VERCEL_PROJECT_PRODUCTION_URL` automatically. Set `NEXT_PUBLIC_SITE_URL=https://carbona.me` explicitly for Production to ensure stable canonical and Open Graph URLs.

The browser-only showcase does not require these account or external API variables. Its figures are illustrative. It does not submit files to a service, save workspace edits to a server, run live AI requests, or process payments. Server-only values must never use the `NEXT_PUBLIC_` prefix.

### Database and API limitation

Production account registration and login use Supabase Auth, with CARBONA company and user profiles stored in PostgreSQL. Row-level security is enabled on application tables, with no direct browser data policies; app access goes through the server-side Prisma connection. Before enabling accounts:

1. Use the existing CARBONA Supabase project and configure its Auth email provider. Keep email confirmation enabled.
2. Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000` in local `.env.local`, and set `NEXT_PUBLIC_SITE_URL=https://carbona.me` in Vercel Production. The source has safe runtime defaults for these origins, but explicit values are required for predictable redirects.
3. Set the Supabase project **Site URL** to `https://carbona.me`. Add `https://carbona.me/api/auth/callback` and `http://localhost:3000/api/auth/callback` to the Auth redirect allowlist. Add only preview origins intentionally used for Auth.
4. Update the Supabase confirmation email template to link directly to the server callback with its token hash. In an HTML `href`, append `&amp;token_hash={{ .TokenHash }}&amp;type=signup` to `{{ .RedirectTo }}` for signup confirmation. For password recovery, append `&amp;token_hash={{ .TokenHash }}&amp;type=recovery`. Do not use a URL fragment or pass arbitrary `next` destinations; the callback accepts only `en` or `ar` and redirects to fixed app routes.
5. Configure `DATABASE_URL` with the existing Supabase transaction-pooler connection string and `DIRECT_URL` with the direct database connection. Preserve supplied query parameters and keep both credentials private.
6. Review the existing database and migration history before applying any migration. Do not run migrations against a database containing unrelated tables or data.
7. Add the required account environment variables above to the Vercel Production environment, then trigger a new build after review.

The required existing variable names are `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, and `NEXT_PUBLIC_SITE_URL`. Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000` in local `.env.local` and `NEXT_PUBLIC_SITE_URL=https://carbona.me` in Vercel Production. Copy no secret values into source control or deployment notes.

The former SQLite migration files are retained under `prisma/sqlite-migrations/` for reference and are not applied by Prisma. Existing SQLite data is not automatically copied to Supabase. Operational integrations, persistent file storage, live AI, and payment processing still need their own compatible services.

## Add the custom domain

1. Open the Vercel project and go to **Settings → Domains**.
2. Add `carbona.me`.
3. Follow Vercel's domain-verification and DNS instructions yourself.
4. Set `NEXT_PUBLIC_SITE_URL=https://carbona.me` in the Production environment and trigger a new deployment.

No DNS records or Vercel account settings have been changed by this work.

## External services and remaining production work

- When a compatible CARBONA API is deployed, set `NEXT_PUBLIC_API_BASE_URL` to its HTTPS origin and configure CORS for `https://carbona.me` and required Vercel preview origins.
- When a compatible AI service is available, set `NEXT_PUBLIC_AI_API_BASE_URL`. If using the bundled Gemini handler instead, store `GEMINI_API_KEY` as a server-only Vercel secret.
- The separate FastAPI project in `backend/carbon-agent-backend/` is not started by the root app and must be deployed/configured independently. Its `.env.example` lists its own required names and placeholders.
- Persistent file storage, a production database/auth setup, live production telemetry, and real payment processing still need compatible backend/provider services. Subscription checkout is disabled until a secure billing provider is connected; the interface does not collect card details or activate a plan.

## Verify before promoting a deployment

Check the production and preview URLs, browser console, API connectivity, Arabic/English direction changes, responsive layouts, and file-preview behavior. Use **Explore Platform** to open the no-account showcase. Service-backed actions remain unavailable until their integrations are configured.
