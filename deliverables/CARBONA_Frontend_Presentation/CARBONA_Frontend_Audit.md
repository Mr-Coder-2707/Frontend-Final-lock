# CARBONA frontend technical audit

## Scope and attribution

This is a read-only inspection of the checked-out repository. Source code can show what is implemented, but it cannot establish which individual authored each feature. The contribution summary below is therefore a map of the frontend present in the project, not a verified authorship record.

## Findings at a glance

| Area | Verified finding | Status |
|---|---|---|
| Framework | Installed versions: Next.js `16.5.0`, React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.5`; `package.json` allows `^16.1.1`, `^19.0.0`, `^5`, and `^4` respectively | Implemented |
| Languages | TypeScript and TSX in the frontend; a separate Python FastAPI service also exists | Implemented |
| Routing | Next App Router locale routes, with client route selection in `AppRoot`; hash deep links are upgraded to path routes | Implemented |
| Styling | Tailwind CSS 4 plus global CSS design tokens and responsive utility classes | Implemented |
| UI building blocks | Local UI wrappers around Radix primitives; Lucide icons | Implemented |
| Client data state | TanStack Query for server data; Zustand for session, skin, and route state; React local state in pages | Implemented |
| API | Typed frontend API clients use `fetch`; same-origin Next route handlers are present. Optional external operational API is configurable | Implemented in code; external service availability unverified |
| Demo mode | Browser showcase fixtures support read-only preview; writes fail as read-only | Implemented, demonstration data only |
| Forms | Handwritten client validation in auth screens; server handlers validate request bodies with Zod | Implemented |
| Authentication | Supabase Auth-backed server routes and signed cookie session code exist. Requires environment configuration | Implemented in code; running account integration unverified |
| Charts | Recharts in dashboard and production views | Implemented in code; data may be showcase fixtures |
| Arabic and RTL | English/Arabic locale dictionaries; document `lang`/`dir` set by locale; directional CSS adjustments | Implemented |
| SEO | Locale-aware metadata, canonical and alternate URLs, Open Graph/Twitter metadata, sitemap, robots, structured data | Implemented in code |
| Deployment | Server runtime is required for API routes; docs describe Vercel setup. No live deployment was verified | Build/deployment configuration present; deployment status unverified |

## Architecture and contribution map

### Pages and reusable interface

- Public landing and gallery pages: `src/app/[locale]/page.tsx`, `src/app/[locale]/gallery/page.tsx`, and `src/components/site/` (**implemented**).
- Authentication and registration screens: `src/components/auth/auth-pages.tsx`, `auth-fields.tsx`, and `auth-shell.tsx` (**implemented UI; service needs configuration**). Forgot-password is explicitly unavailable in the current UI.
- Workspace shell and navigation: `src/components/app/app-shell.tsx` (**implemented**).
- Dashboard with summary and analytics: `src/components/app/dashboard-page.tsx` (**implemented UI; showcase data is illustrative; live data depends on API configuration**).
- Emissions records, upload, and validation views: `src/components/app/records-page.tsx` and `records-upload.tsx` (**implemented UI and request paths; live ingestion requires services**).
- Production analytics: `src/components/app/production-page.tsx` (**implemented UI; Recharts; data source depends on mode/configuration**).
- Reports and report preview: `src/components/app/reports-page.tsx` and `report-preview.tsx` (**implemented UI and API paths; generated report service was not operationally verified**).
- AI assistant: `src/components/app/ai-assistant-page.tsx` (**implemented interface**). A Next handler and Gemini server adapter exist, but the browser client uses `NEXT_PUBLIC_AI_API_BASE_URL`; an actual configured end-to-end request was not verified. Describe AI as an integration path/UI, not a proven live service.
- Settings, administration, pricing, and subscriptions: `src/components/app/settings-page.tsx`, `admin-page.tsx`, `subscription-pages.tsx` (**implemented UI/API paths; provider readiness is configuration-dependent**).
- Reusable primitives: `src/components/ui/` wraps accessible Radix components; `src/components/shared/` contains site-wide pieces.

Personal authorship of these files cannot be inferred from code inspection. Present them as your work only to the extent that you personally developed them.

## Technology decisions and data flow

### Framework, language, and routing

The installed dependency versions were inspected from `node_modules`: Next.js 16.5.0, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5. `package.json` declares compatible ranges beginning at Next.js ^16.1.1, React ^19.0.0, TypeScript ^5, and Tailwind ^4. App Router files are under `src/app/`; the locale layout awaits route params and sets Arabic/English document direction (`src/app/[locale]/layout.tsx`). `src/components/app-root.tsx` dynamically imports workspace screens. `src/lib/router.tsx` maintains a route/locale store and syncs navigation with `next/navigation`; old `#/...` links are upgraded to localized path routes. This combines file-based entry points with an in-app route registry for workspace views.

### Styling and reusable components

`src/app/globals.css` defines CSS variables, skin palettes, RTL fixes, and responsive styling. Tailwind CSS 4 is configured through `@tailwindcss/postcss` and `postcss.config.mjs`. `src/components/ui/` contains local wrappers around Radix UI primitives, with `class-variance-authority`, `clsx`, and `tailwind-merge` supporting variants/class composition. `lucide-react` supplies icons. Fonts are Inter, Geist Mono, and Cairo through `next/font/google` in the locale layout; build-time font fetching is noted in the README.

### State and requests

`src/components/providers.tsx` configures TanStack Query with a 30-second stale time, one retry, and no focus refetch. `src/store/session.ts` and `src/store/skin.ts` use Zustand. `src/lib/api/client.ts` centralizes JSON/FormData/blob `fetch`, credentials, request timeout/abort handling, HTTP errors, and showcase responses. `src/lib/api/` defines API-specific wrappers. When showcase mode is active, GETs return fixtures and non-GET calls throw `SHOWCASE_READ_ONLY` (`src/lib/showcase.ts`, `client.ts`). Do not describe preview uploads as server processing.

The repository has same-origin handlers under `src/app/api/`. Operational API calls default to same-origin `/api` unless `NEXT_PUBLIC_API_BASE_URL` sets another origin. `src/lib/api/analytics.ts` switches between showcase analytics and live endpoints. A separate FastAPI service is in `backend/carbon-agent-backend/`; it is not started by the root Next app. Its relationship to the active frontend runtime is not established by the presence of that directory alone.

### Forms and access

`src/components/auth/auth-pages.tsx` uses controlled React state and explicit field checks (required values, email shape, password length, confirmation match). API handlers validate server requests with Zod, for example `src/app/api/auth/login/route.ts` and `src/app/api/ai/chat/route.ts`. There is no React Hook Form dependency in `package.json`.

`src/lib/api/auth.ts` sends credentials to same-origin `/api/auth/*` routes. Server code calls Supabase Auth and issues application session cookies (`src/app/api/auth/login/route.ts`, `src/lib/server/supabase-auth.ts`, `src/lib/auth/session-cookie.ts`). Frontend route gating is in `src/components/app-root.tsx`; role checks exist there and in server authorization code. Account flows need Supabase/database/session secrets; current environment readiness was not inspected.

### Visualization, localization, and responsiveness

`recharts` is used in `src/components/app/dashboard-page.tsx` and `production-page.tsx`. English and Arabic resources are `src/lib/i18n/en.ts` and `ar.ts`; `src/lib/i18n/locales.ts` defines `en`/`ar` and `ltr`/`rtl`. Logical CSS properties and explicit chart/icon flips appear in `src/app/globals.css`. Responsive Tailwind breakpoints such as `sm:`, `md:`, `lg:`, and `xl:` are used across pages.

### SEO, performance, build, and deployment

`src/lib/seo.ts` builds locale-specific canonical, hreflang, Open Graph, and Twitter metadata; `src/app/sitemap.ts` and `robots.ts` expose crawler files. `src/app/[locale]/layout.tsx` supplies metadata and Google font setup. `src/components/app-root.tsx` dynamically loads non-landing screens; `next/image` is used for assets, although `next.config.ts` sets `images.unoptimized: true`. The static landing route is intended to render through Next; this is not a static-export-only app because request-time API handlers exist. `package.json` defines `next dev`, `next build`, lint, and test scripts. `DEPLOYMENT.md` describes Vercel setup, but this audit did not verify a live deployment or secrets/configuration.

## Brand and screenshot evidence

- `public/mascot.png` is the project’s actual transparent mascot artwork. `src/components/shared/logo.tsx` constructs the interface lockup from that image plus editable Arabic and CARBONA text.
- No standalone official CARBONA logo SVG/transparent logo lockup, brand guide, or real captured product-interface screenshot was identified in the inspected assets.
- Several promotional images are in `public/images/`. `src/lib/seo.ts` explicitly describes them as generated promotional artwork and says the pictured platform dashboard is illustrative. They must not be presented as actual product UI.
- The slide deck uses only mascot artwork and project palette cues, and labels illustrative visuals where applicable. No fabricated dashboard screenshot is included.
- The palette in `src/app/globals.css` is code-derived, not a supplied formal brand specification. The core CSS variables use deep green/forest, warm ivory, and gold; multiple selectable skins exist.

## Claims to avoid

1. Do not say live production data, file processing, account creation, payments, or AI answers were tested or are connected in the current deployment.
2. Do not describe showcase values as real company measurements; preview mode is read-only and illustrative.
3. Do not call promotional mock dashboard artwork a real screenshot.
4. Do not claim the standalone FastAPI service is wired into the active Next frontend unless you can demonstrate that integration.
5. Do not claim SEO, performance, or accessibility scores; only code mechanisms were inspected.
6. Do not claim sole authorship of every listed screen based only on repository inspection.

## Primary evidence paths

- `package.json`, `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`
- `src/app/[locale]/layout.tsx`, `src/app/[locale]/page.tsx`, `src/app/[locale]/[...slug]/page.tsx`
- `src/components/app-root.tsx`, `src/lib/router.tsx`, `src/components/providers.tsx`
- `src/lib/api/client.ts`, `src/lib/api/analytics.ts`, `src/lib/api/auth.ts`, `src/lib/ai/client.ts`, `src/lib/showcase.ts`
- `src/components/app/dashboard-page.tsx`, `records-page.tsx`, `production-page.tsx`, `reports-page.tsx`, `ai-assistant-page.tsx`
- `src/components/auth/auth-pages.tsx`, `src/app/api/auth/login/route.ts`, `src/app/api/ai/chat/route.ts`
- `src/lib/i18n/locales.ts`, `src/lib/i18n/en.ts`, `src/lib/i18n/ar.ts`, `src/app/globals.css`
- `src/lib/seo.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `DEPLOYMENT.md`
- `src/components/shared/logo.tsx`, `public/mascot.png`, `public/images/platform/carbona-platform-overview-artwork.webp`
