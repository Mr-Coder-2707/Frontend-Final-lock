# CARBONA

CARBONA is a bilingual (English and Arabic) carbon accounting application for Egyptian businesses. It uses the Next.js App Router, React, TypeScript, Tailwind CSS, and shadcn-style UI components.

## Project layout

- `src/app/` contains the Next.js routes, metadata, styles, and request-time API handlers.
- `src/components/` contains the public landing page, authentication screens, workspace views, and shared UI.
- `src/lib/api/` and `src/lib/ai/` contain service clients and the browser showcase fixtures.
- `prisma/` contains the PostgreSQL schema and active migrations; the former SQLite migration history is archived in `prisma/sqlite-migrations/`.
- `backend/carbon-agent-backend/` contains a separate FastAPI service; it is not started by the root Next.js app.

The public landing page is server-rendered. The workspace uses client-side hash routes such as `/#/dashboard`.

## Requirements

- Node.js 24 or newer
- pnpm (the repository includes `pnpm-lock.yaml`)
- Network access for the first install and production build because Next.js downloads configured fonts at build time

## Run locally

```sh
pnpm install --frozen-lockfile
Copy-Item .env.example .env
pnpm dev
```

In PowerShell, run `Copy-Item` as shown; on macOS/Linux use `cp .env.example .env`. Visitors can select **Explore Platform** on the landing page to enter the browser-only workspace without an account. Sample metrics are illustrative. Files added in preview remain in the current browser session and are not uploaded or processed.

The API route handlers use the Next.js server runtime. Production accounts use Supabase Auth and PostgreSQL, with row-level security preventing direct browser access to application tables; they remain unavailable until the required Supabase and database environment variables are configured.

## Environment variables

Public browser values are inlined at build time:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical site origin; use `https://carbona.me` in Production. |
| `NEXT_PUBLIC_API_BASE_URL` | Optional origin of a compatible operational-data API. Leave blank for the browser showcase. |
| `NEXT_PUBLIC_AI_API_BASE_URL` | Optional origin of a compatible AI service. Leave blank until connected. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key; safe for browser use. |

Server-only account variables are `DATABASE_URL` (Supabase pooler URL), `DIRECT_URL` (direct PostgreSQL URL for migrations), `AUTH_SECRET` (random value of at least 32 characters), and `SUPABASE_SECRET_KEY` (server-only Supabase secret key used for account cleanup). Add these values to Vercel manually; never expose them through `NEXT_PUBLIC_*`. `GEMINI_API_KEY` is optional, with optional `GEMINI_MODEL`, `GEMINI_TEMPERATURE`, and `GEMINI_MAX_OUTPUT_TOKENS`.

The separate FastAPI application has its own placeholders in `backend/carbon-agent-backend/.env.example`. See [DEPLOYMENT.md](DEPLOYMENT.md) for variable scope, Vercel setup, and the current backend limitations.

## Commands

```sh
pnpm dev                   # Start the Next.js app
pnpm test                  # Run Node.js unit tests
pnpm lint                  # Lint app source, tests, and Next config
pnpm exec tsc --noEmit     # Type-check the project
pnpm build                 # Build for the Next.js server runtime
```

Run `pnpm build` to create the production build. For a new Supabase database, apply the checked-in PostgreSQL migrations with `pnpm db:migrate:deploy` after setting `DATABASE_URL` and `DIRECT_URL`.

### Local SQLite authentication

For isolated development/testing without Supabase Auth, copy `.env.local.example` to `.env.local`, then run `npm install`, `npm run db:validate:local`, `npm run db:migrate:local`, and `npm run dev`. The local schema and data file are separate from PostgreSQL; details and account-linking behavior are in [docs/local-auth.md](docs/local-auth.md). Set `AUTH_MODE=supabase` (or remove `AUTH_MODE`) to keep the existing auth/database path.

## Deployment

This project is not a static export: the request-time handlers under `src/app/api/` require a Next.js server runtime. Vercel should use the Next.js framework preset and no custom output directory. Follow [DEPLOYMENT.md](DEPLOYMENT.md) for exact import, build, environment, custom-domain, and limitation instructions.

## SEO and localization

The application includes page metadata, canonical URL handling, Open Graph/Twitter tags, Organization/WebSite structured data, sitemap, robots metadata, and `public/llms.txt`. English LTR and Arabic RTL are supported in the client interface.

## Repository hygiene

Keep `.env`, service credentials, local databases, generated output, and dependency directories out of Git. Example files use placeholders only. Review both the current changes and complete Git history for sensitive data before publishing; removing a secret from the latest tree does not remove it from earlier commits.
