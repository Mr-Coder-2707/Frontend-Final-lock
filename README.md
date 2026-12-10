# CARBONA

CARBONA is a bilingual (English and Arabic) carbon accounting application for Egyptian businesses. It uses the Next.js App Router, React, TypeScript, Tailwind CSS, and shadcn-style UI components.

## Project layout

- `src/app/` contains the Next.js routes, metadata, styles, and request-time API handlers.
- `src/components/` contains the public landing page, authentication screens, workspace views, and shared UI.
- `src/lib/api/` and `src/lib/ai/` contain service clients and the browser showcase fixtures.
- `prisma/` contains the local SQLite schema and migrations.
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

`LOCAL_BACKEND_ENABLED=1` selects the Next.js server runtime required by the API route handlers. The included SQLite database is for development only.

## Environment variables

Public browser values are inlined at build time:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical site origin; use `https://carbona.me` in Production. |
| `NEXT_PUBLIC_API_BASE_URL` | Optional origin of a compatible operational-data API. Leave blank for the browser showcase. |
| `NEXT_PUBLIC_AI_API_BASE_URL` | Optional origin of a compatible AI service. Leave blank until connected. |

Local/server-only root variables are `DATABASE_URL`, `AUTH_SECRET`, and `GEMINI_API_KEY`, with optional `GEMINI_MODEL`, `GEMINI_TEMPERATURE`, and `GEMINI_MAX_OUTPUT_TOKENS`. The SQLite URL in `.env.example` is local-only; production account creation and login remain disabled until durable database and auth support are implemented. Do not expose server-only values through `NEXT_PUBLIC_*`.

The separate FastAPI application has its own placeholders in `backend/carbon-agent-backend/.env.example`. See [DEPLOYMENT.md](DEPLOYMENT.md) for variable scope, Vercel setup, and the current backend limitations.

## Commands

```sh
pnpm dev                   # Start the Next.js app
pnpm test                  # Run Node.js unit tests
pnpm lint                  # Lint app source, tests, and Next config
pnpm exec tsc --noEmit     # Type-check the project
pnpm build                 # Build for the Next.js server runtime
```

Run `pnpm build` with `LOCAL_BACKEND_ENABLED=1`. Prisma commands initialize or migrate the local SQLite database; do not run database reset commands against production data.

## Deployment

This project is not a static export: the request-time handlers under `src/app/api/` require a Next.js server runtime. Vercel should use the Next.js framework preset and no custom output directory. Follow [DEPLOYMENT.md](DEPLOYMENT.md) for exact import, build, environment, custom-domain, and limitation instructions.

## SEO and localization

The application includes page metadata, canonical URL handling, Open Graph/Twitter tags, Organization/WebSite structured data, sitemap, robots metadata, and `public/llms.txt`. English LTR and Arabic RTL are supported in the client interface.

## Repository hygiene

Keep `.env`, service credentials, local databases, generated output, and dependency directories out of Git. Example files use placeholders only. Review both the current changes and complete Git history for sensitive data before publishing; removing a secret from the latest tree does not remove it from earlier commits.
