# CARBONA Supabase and Production Environment Audit

**Audit date:** 2026-12-26  
**Scope:** Read-only review of the root Next.js application, its local environment variable *names/presence*, Prisma schema and migrations, deployment configuration, and unauthenticated public-site access. No environment values were displayed. No account, database, Supabase, or Vercel settings were changed.

## Executive summary

**Overall result: FAIL for production account readiness; NOT VERIFIED for actual production connectivity.** The root app uses Supabase Auth for identity and a custom HMAC-signed `carbona_session` cookie for CARBONA API sessions. Prisma stores CARBONA profiles and application data in PostgreSQL. There is no browser Supabase client and no email-confirmation callback route or code exchange in the root app.

The redirect defect is established at source level: both registration routes set Supabase `emailRedirectTo` exclusively from `NEXT_PUBLIC_SITE_URL`. That variable is absent from the root `.env.local` and `.env` files (the example has a placeholder). Therefore, local signup sends no explicit redirect URL and delegates the target to the Supabase project's Dashboard Site URL. If that setting is `http://localhost:3000`, Supabase sends the confirmation link to localhost. This is consistent with the reported symptom. The production Vercel value and Dashboard Site URL cannot be inspected here, so the runtime destination and exact Dashboard state are not independently verified.

The reported callback error also fits the code: no root route handles a Supabase confirmation token or PKCE authorization code, and no `verifyOtp` or `exchangeCodeForSession` call exists. A confirmed account can later sign in through the API, which explains why a later login may succeed even though the confirmation link failed to establish an app session.

The production website could not be fetched by the available web or network tools. Vercel environment values, production deployment identity, live Supabase project identity, database connectivity, schema state, email template, Auth provider settings, and RLS state are therefore NOT VERIFIED. Do not promote this source as production account-ready until the redirect/callback design is fixed and those settings are checked.

## Actual authentication architecture

- `src/app/api/auth/register/company/route.ts` and `src/app/api/auth/register/employee/route.ts` call Supabase `auth.signUp` from server-side route handlers.
- `src/app/api/auth/login/route.ts` calls Supabase `auth.signInWithPassword`, maps the Supabase user ID to `User.authUserId` in Prisma, then issues the app cookie.
- `src/lib/server/supabase-auth.ts` creates server-only Supabase clients with the public publishable key for Auth and the secret key for admin cleanup. `persistSession`, auto refresh, and URL detection are disabled. There is no browser client in the root `src` tree.
- `src/lib/auth/crypto.ts` issues/verifies a custom HS256 JWT-style token; `src/lib/auth/session-cookie.ts` stores it as `carbona_session`. It is independent of Supabase access/refresh tokens. Supabase Auth is used to validate credentials; app API requests are then authorized against the local profile and cookie.
- `src/proxy.ts` handles locale routing only. It is not an authentication middleware. Protected APIs use `withSession`/`getSessionUser` in `src/lib/auth/session.ts`.
- Root app has no callback, password-reset, or confirmation route. `ForgotPasswordPage` currently renders an unavailable message (`src/components/auth/auth-pages.tsx`).

## Environment variable inventory

“Local present” below means a non-empty assignment exists in `.env.local`; this says nothing about correctness, validity, or which remote project/database it identifies. `.env` presence is reported separately. Production scope and values are inaccessible.

| Variable | Code use / requirement | `.env.local` | `.env` | Production Vercel |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Auth and admin client; required | Present | Absent | NOT VERIFIED |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Auth client; required | Present | Absent | NOT VERIFIED |
| `SUPABASE_SECRET_KEY` | Admin client used for signup rollback; required for registration configuration | Present | Absent | NOT VERIFIED |
| `DATABASE_URL` | Prisma runtime connection; required | Present | Present | NOT VERIFIED |
| `DIRECT_URL` | Prisma direct/CLI connection (`prisma/schema.prisma`); required by schema tooling | Present | Absent | NOT VERIFIED |
| `AUTH_SECRET` | HS256 session signing; production requires >=32 chars | Present | Present | NOT VERIFIED |
| `NEXT_PUBLIC_SITE_URL` | Registration email redirect and canonical site URL; materially required for correct redirects | Absent | Absent | NOT VERIFIED |
| `POSTGRES_PRISMA_URL` | No root app reference; not required by this schema | Absent | Absent | NOT VERIFIED |
| `POSTGRES_URL` | No root app reference; not required by this schema | Absent | Absent | NOT VERIFIED |
| `SITE_URL` | No environment read; code exports a derived constant from `NEXT_PUBLIC_SITE_URL`, Vercel URL, or fallback | Absent | Absent | NOT VERIFIED |
| `NEXT_PUBLIC_API_BASE_URL` | Optional external operational API base | Absent | Present | NOT VERIFIED |
| `NEXT_PUBLIC_AI_API_BASE_URL` | Optional external AI API base | Absent | Present | NOT VERIFIED |
| `GEMINI_API_KEY` | Optional bundled server-side AI integration/health status | Present | Present | NOT VERIFIED |
| `GEMINI_MODEL` | Optional model selector | Present | Present | NOT VERIFIED |
| `GEMINI_TEMPERATURE` | Optional generation setting | Present | Present | NOT VERIFIED |
| `GEMINI_MAX_OUTPUT_TOKENS` | Optional generation setting | Present | Present | NOT VERIFIED |
| `VERCEL_PROJECT_PRODUCTION_URL` | Vercel-provided metadata fallback in `src/lib/site.ts` | N/A | N/A | NOT VERIFIED |
| `NODE_ENV` | Runtime cookie security and diagnostics | Platform/runtime | Platform/runtime | NOT VERIFIED |

No credential or connection-string values are included in this report. `.gitignore` ignores `.env*` and explicitly allows `.env.example`; `git ls-files` showed only `.env.example` among the root env files, so `.env` and `.env.local` are not tracked. The root `.env.example` includes the required names and placeholders. Do not copy credentials into the report or commit local env files.

## Local vs production configuration

| Check | Status | Evidence and risk | Recommended resolution |
| --- | --- | --- | --- |
| Local root Supabase env names exist | PASS (presence only) | `.env.local` contains the three Supabase variable names needed for Auth/signup configuration. Their values were not read. | Keep these local-only and validate project identity privately. |
| Local redirect origin configured | FAIL | Root `.env.local` and `.env` omit `NEXT_PUBLIC_SITE_URL`; both signup routes pass its optional value as `emailRedirectTo`. | Set the local origin to `http://localhost:3000` in the local environment. |
| Production Supabase project matches local | NOT VERIFIED | Vercel configuration and secrets are not accessible; local and production URLs cannot be compared. | Privately compare the Supabase project URL/project reference in local and Vercel Production. Confirm the database URLs target the same intended project. |
| Vercel required variables are present/correct | NOT VERIFIED | No authenticated Vercel project/environment inspection was available. | In Vercel Project Settings → Environment Variables, verify Production scope and redeploy after changes. Never paste values into tickets/reports. |
| Domain metadata fallback | WARNING | `src/lib/site.ts` falls back to `https://www.carbona.me`, while requested production domain is `https://carbona.me`. `NEXT_PUBLIC_SITE_URL` is absent locally; production domain setup is unverified. | Explicitly set canonical production URL and verify www/apex redirect policy in Vercel/DNS. |

## Supabase integration findings

| Finding | Status | Evidence | Risk | Recommended resolution |
| --- | --- | --- | --- | --- |
| Server Auth client separation | PASS (source) | `src/lib/server/supabase-auth.ts` uses publishable key for normal Auth and secret key only for admin deletion; module is `server-only`. | Correct key boundary in source; remote values remain unverified. | Keep secret key server-only and rotate if it was ever exposed. |
| No browser session integration | WARNING | No Supabase browser client in root `src`; custom session cookie is the app session. | Confirmation cannot create the app cookie through an existing callback. | Implement a deliberate confirmation flow compatible with the custom session design. |
| Admin secret required for registration | WARNING | Registration configuration requires `SUPABASE_SECRET_KEY` even on successful profile creation because rollback needs admin deletion. | Signup is unavailable if the secret is absent; overly broad powerful key exposure is high impact. | Verify secret-only server environment; consider least-privilege supported key strategy and preserve rollback behavior. |
| Dashboard project consistency | NOT VERIFIED | No Dashboard or Vercel credentials. | Production may use a different Supabase project or database from local. | Compare project reference and DB target manually, without exposing credentials. |

## Registration and email confirmation flow

1. Company or employee form calls `authApi.registerCompany` / `registerEmployee` (`src/components/auth/auth-pages.tsx`; API wrappers in `src/lib/api/auth.ts`).
2. Browser calls `/api/auth/register/company` or `/api/auth/register/employee`.
3. API validates inputs, applies a database-backed rate limit, and checks profile/invite conflicts.
4. API calls Supabase `auth.signUp` with email/password and `options.emailRedirectTo` set from `process.env.NEXT_PUBLIC_SITE_URL?.trim()`.
5. The route creates the company/user profile in PostgreSQL through Prisma. If Supabase returns a session, it issues `carbona_session`; if email confirmation is required, session is null and UI displays “check your email”.
6. Clicking the email link is expected to return to a URL accepted by Supabase. **There is no app route to process `token_hash`/`type` or a PKCE `code`, and no `verifyOtp`/`exchangeCodeForSession` call.**
7. No callback code creates `carbona_session`, and no callback performs a localized redirect. A later login does a fresh Supabase password sign-in, loads the Prisma profile, and then creates the custom cookie.

| Finding | Status | Evidence | Risk | Recommended resolution |
| --- | --- | --- | --- | --- |
| Registration email destination | FAIL | Company route line 175 and employee route line 71 supply only `NEXT_PUBLIC_SITE_URL`; local files do not define it. | Supabase uses its configured default Site URL, which can be localhost and can make production registration links wrong if production env is absent. | Supply explicit environment-aware URL and validate it against an allowlist; avoid relying on Dashboard default for app origin. |
| Callback implementation | FAIL | Root route tree has no `/auth/callback` route; no `verifyOtp`, `exchangeCodeForSession`, `TokenHash`, or confirmation handler found. | Link may land on an unrelated page or show an error; app session is never established from confirmation. | Add a server callback route that validates supported Supabase confirmation flow, handles errors/replay, creates the app session only after verified identity/profile lookup, and redirects to a locale-safe path. |
| Company and employee profile status | WARNING | Company signup profile is persisted `ACTIVE` before email confirmation; employee profile is `PENDING`. Login does not reject `PENDING` status, only `INACTIVE` (`auth-login.ts`). | A confirmed account can be provisioned before confirmation; employee pending status does not currently block login. | Define one consistent activation policy and enforce it server-side in login/session authorization. |
| Duplicate signup rollback | WARNING | On profile failure, admin client deletes Supabase user; outcomes are mapped and logged without credentials. | Temporary cross-system inconsistency possible if rollback fails; response marks cleanup pending. | Monitor cleanup-pending incidents and provide safe reconciliation process. |
| Arabic/English redirect | FAIL | Locale helpers support `/en` and `/ar`, but signup redirect contains no locale or callback route. | Confirmation cannot reliably return users to the originating language. | Encode a validated locale/state in callback flow and redirect to `localizedPath(locale, ...)`. |

## Root cause of localhost redirect

**Established source cause:** `NEXT_PUBLIC_SITE_URL` is the only explicit email redirect source in both signup handlers. It is absent from root `.env.local` and `.env`; the Supabase SDK therefore receives no explicit redirect target. Supabase then applies its Dashboard Site URL/default redirect. A Dashboard Site URL of localhost explains the reported link exactly. The production Vercel variable and Dashboard setting are not visible, so this is the definitive code path and the most likely root cause, but the exact live Dashboard value cannot be independently proven here.

**Callback error cause:** even with the correct domain, the root application has no callback handler for Supabase email confirmation/PKCE and cannot exchange/verify the link or mint `carbona_session`. This is an independently confirmed source defect.

**Manual Dashboard checks:** set Site URL to `https://carbona.me`; allow only the intended local, apex production, and required Vercel preview callback URLs; confirm email confirmation is enabled as intended; inspect the confirmation email template for `{{ .ConfirmationURL }}` and redirect parameters; verify email provider/delivery settings. These Dashboard details cannot be read from source.

## Session and cookie security

| Finding | Status | Evidence | Risk | Recommended resolution |
| --- | --- | --- | --- | --- |
| Custom token signing | PASS (source) | `src/lib/auth/crypto.ts` uses HMAC-SHA256, timing-safe signature comparison, expiration checks, and requires a 32+ character production `AUTH_SECRET`. | Secret rotation invalidates sessions; production secret quality is unverified. | Verify a unique high-entropy production secret and document rotation. |
| Cookie flags | PASS (source) | `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` only when `NODE_ENV=production`; no explicit Domain (host-only). | Correct baseline for same-site app. | Confirm production runtime is `NODE_ENV=production`; keep host-only cookie unless cross-subdomain need is documented. |
| Session expiry/refresh | PASS (source) | 7-day normal and 30-day remember windows; absolute cap 30/90 days; `/api/auth/me` renews when half-window threshold reached. | Cookie is app-managed; Supabase session revocation/refresh does not revoke existing app cookie. | Add explicit account disable/revocation policy and verify all privileged endpoints recheck DB status. |
| Logout | WARNING | `src/app/api/auth/logout/route.ts` clears only `carbona_session`; does not call Supabase signOut. | Supabase SDK session is not persisted in this architecture, so this is likely consistent; any future browser Supabase session would survive. | Keep architecture explicit and test logout against intended semantics. |
| CSRF | WARNING | SameSite Lax is present, but state-changing API routes do not show a shared Origin/CSRF-token validation layer. | Cross-site requests may still be relevant for same-site top-level behaviors and browser compatibility; SameSite alone is not a complete policy. | Audit all cookie-authenticated mutations and add strict Origin/Host validation or CSRF tokens where needed. |
| Rate limiting | WARNING | Persistent DB-backed limits exist for signup/login (5/hour and 10/15 min by hashed email). | Shared-table fixed-window checks are not atomic across concurrent requests and are not IP/network based. | Use atomic database operation or managed edge limiter; add abuse controls that avoid account enumeration. |
| Password reset | FAIL | Forgot-password UI says unavailable; no reset API/callback found. | Users have no recovery path. | Implement Supabase reset email and secure callback/session flow before claiming full auth readiness. |

## Database and Prisma findings

| Finding | Status | Evidence | Risk | Recommended resolution |
| --- | --- | --- | --- | --- |
| PostgreSQL + Prisma configuration | PASS (source) | `prisma/schema.prisma` uses PostgreSQL, `DATABASE_URL`, and `DIRECT_URL`; Prisma client is cached in `src/lib/db.ts`. | Actual pooler mode/connection targets cannot be verified. | Verify `DATABASE_URL` uses a compatible Supabase pooler for serverless runtime and `DIRECT_URL` is direct for migrations. |
| `POSTGRES_*` variable names | PASS | No root Prisma or app references to `POSTGRES_PRISMA_URL` or `POSTGRES_URL`. | Setting unused names alone will not configure this schema. | Configure names actually read by schema/runtime. |
| Migration baseline | NOT VERIFIED | Two PostgreSQL migration directories exist, including initial schema and RLS migration; no database inspection/migration was run. | Production may not have these migrations applied or may have drift. | Read migration history and schema state in a controlled manual review; do not blindly run deploy against existing data. |
| RLS | WARNING / NOT VERIFIED | Migration enables RLS on listed application tables, but policies are not created there. Prisma server connection bypass behavior depends on its database role; actual grants/policies are not inspectable. | Browser access has no direct policies by design; server Prisma access depends on credentials and DB role. | Verify RLS is enabled on deployed tables, policies/grants are intentional, and Prisma server role is private and appropriately privileged. |
| User identity mapping | PASS (source) | `User.authUserId` is nullable unique and login maps strictly by Supabase ID. | Profile and auth-user lifecycle can diverge if rollback/removal fails. | Add safe reconciliation/monitoring for orphaned or unconfirmed identities. |
| Schema indexes/relations | WARNING | IDs/unique constraints, company ownership relations, and some indexes are defined; many frequent company-scoped reads have no explicit compound indexes in schema. | Potential performance degradation as tenant data grows. | Review query plans and add indexes based on production workload. |
| Connection pooling | NOT VERIFIED | Deployment doc recommends transaction pooler and `pgbouncer=true`; actual URL values were not read. | Serverless connection exhaustion or migration connection failures. | Check Supabase pooler mode and URL options privately; keep direct URL for migration tooling. |

## Vercel deployment readiness

| Finding | Status | Evidence | Risk | Recommended resolution |
| --- | --- | --- | --- | --- |
| Framework/build config | PASS (source) | `vercel.json` uses Next.js framework and `pnpm build`; package build runs `prisma generate && next build`; `next.config.ts` has no custom runtime/export config. | Build/deployment was not run as audit forbids changes and production access is unavailable. | Verify Vercel uses repository root, compatible Node, lockfile install, and all env values in correct scopes. |
| Runtime API routes | PASS (source) | API route handlers are present; `DEPLOYMENT.md` correctly notes these require server runtime, not static export. | Static export would break app APIs. | Keep Next.js server deployment output. |
| Production variables / app connectivity | NOT VERIFIED | Vercel project settings inaccessible. `/api/health` source returns database/schema and auth config status but is not a proof of external Supabase identity. | Cannot say Vercel has the required values or points to intended project. | Verify variables in Vercel and inspect health endpoint privately; do not expose its response if it reveals configuration state. |
| Domain and redirect readiness | FAIL | No code callback; local site URL absent; production settings inaccessible. | Confirmation workflow is not production-ready. | Fix callback and explicit origins, then verify settings and run a controlled end-to-end test with a designated test account. |

## Production website verification

**Status: NOT VERIFIED.** The available web tool reported `https://carbona.me` inaccessible, and the direct HTTP request failed before an HTTP status or response body was available. No registration or login form was submitted. No public routes or redirect status codes could be observed. This does not establish whether the site is down; it means this audit environment could not reach it.

## Priority issues

### Critical

- **FAIL — Confirmation flow has no callback handler.** Add secure confirmation/PKCE processing before production account onboarding.
- **NOT VERIFIED — Production Supabase, DB, and Vercel values/project identity.** Verify privately before deployment or user registration.

### High

- **FAIL — Redirect URL falls through to Supabase Dashboard default.** Explicitly configure `NEXT_PUBLIC_SITE_URL` per environment and use validated callback URLs.
- **FAIL — Password recovery unavailable.** Implement and secure reset flow.
- **WARNING — Activation status inconsistency.** Company profiles become ACTIVE before confirmation and employee PENDING status is not blocked by login.
- **WARNING — CSRF policy not evident.** Review cookie-authenticated mutation endpoints.

### Medium

- **WARNING — Admin secret is required for signup rollback.** Confirm Vercel server-only scope and least-privilege approach.
- **NOT VERIFIED — Database migrations, pooler parameters, and deployed RLS/policies.** Verify live schema and role behavior.
- **WARNING — Database fixed-window rate limiter may race under concurrency and has limited abuse signals.** Make increments atomic and review abuse protection.
- **WARNING — Canonical domain fallback uses `www.carbona.me`.** Set and verify intended apex/www policy.

### Low

- **WARNING — Several tenant-scoped relations lack obvious compound indexes.** Review query plans and add indexes when justified.
- **NOT VERIFIED — Public production routes/status codes.** Repeat from an environment with network access.

## Recommended remediation order

1. Privately verify the intended Supabase project and PostgreSQL database targets match between local and Vercel Production; verify required Vercel variables by name and environment scope without copying values elsewhere.
2. Add a server confirmation callback that validates Supabase confirmation/PKCE parameters, checks the user/profile mapping, applies the account activation policy, issues `carbona_session`, and safely redirects to `/en` or `/ar`.
3. Set explicit local and production site origins; configure Supabase Site URL, exact allowed callback URLs, and confirmation email template links. Keep preview allowlists constrained.
4. Align company/employee confirmation and account status rules, and enforce them at login and authorization boundaries.
5. Implement password reset end to end using the same callback/session security model.
6. Review CSRF protections and make rate-limit updates atomic; keep admin credentials server-only.
7. Verify production migration history/schema, pooler/direct URL roles, RLS/policies, and table access. Do not run migrations until the existing database has been safely assessed.
8. After code and settings are corrected, verify the deployed site and use a designated test account to check email confirmation, both locales, cookie flags, login, logout, reset, and health. This audit performed none of these stateful tests.

## Manual Supabase Dashboard actions required

- Confirm the project URL matches the intended local/production project.
- Set Authentication → URL Configuration Site URL to `https://carbona.me` and add the exact callback URLs required for `http://localhost:3000`, production apex domain, and only the necessary Vercel previews.
- Inspect the confirmation email template and ensure it routes through the implemented callback while preserving the Supabase token/code parameters.
- Verify email confirmation and SMTP/provider configuration, sender/domain verification, and delivery settings.
- Inspect deployed schema migration history, RLS enablement/policies, grants, and database roles privately.
- Rotate any secret that was previously shared or committed; no secret values were included in this audit.

## Final production readiness checklist

- [ ] Vercel Production Supabase URL matches the intended project.
- [ ] Vercel Production DB URLs target that project's PostgreSQL database and use suitable runtime/direct connections.
- [ ] Required Supabase, DB, `AUTH_SECRET`, and admin cleanup values are present in the correct scopes.
- [ ] Explicit local/production site URLs are configured; Dashboard Site URL and redirect allowlist are correct.
- [ ] Confirmation callback verifies Supabase confirmation/PKCE and issues the custom session only after successful validation.
- [ ] English and Arabic confirmation redirects preserve locale and reject untrusted destinations.
- [ ] Account status policy blocks unconfirmed/ineligible accounts consistently.
- [ ] Password reset flow is complete.
- [ ] Cookie flags, CSRF controls, rate limits, logout, and session revocation behavior are verified.
- [ ] Deployed migrations, RLS, policies, grants, and schema are checked without applying unreviewed migrations.
- [ ] `https://carbona.me` and public auth routes respond as expected; controlled end-to-end test is successful.
- [ ] Production build/deployment settings and health checks are verified.

## Evidence locations

- `src/app/api/auth/register/company/route.ts:170-175`
- `src/app/api/auth/register/employee/route.ts:66-71`
- `src/lib/server/auth-registration.ts:110-131, 202-224`
- `src/app/api/auth/login/route.ts:32-53`
- `src/lib/server/auth-login.ts:62-116`
- `src/lib/server/supabase-auth.ts:1-93`
- `src/lib/auth/crypto.ts:8-15, 46-60, 66-118`
- `src/lib/auth/session-cookie.ts:8-23`
- `src/lib/auth/resolve-session.ts:26-58`
- `src/app/api/auth/logout/route.ts:1-9`
- `src/proxy.ts:8-28`
- `src/lib/site.ts:1-18`
- `src/app/[locale]/[...slug]/page.tsx:1-43`
- `src/components/auth/auth-pages.tsx` (registration confirmation states and unavailable reset page)
- `prisma/schema.prisma:5-8` and root `.env.example`
- `prisma/migrations/20261210233000_postgresql_initial/` and `prisma/migrations/20261211000000_enable_row_level_security/`
- `vercel.json`, `package.json`, `.gitignore`, and `DEPLOYMENT.md`
