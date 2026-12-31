# Local SQLite authentication

Local mode is an isolated development/test environment. It uses a separate SQLite copy of the CARBONA data model, including companies, users, records, reports, and ownership relations. The existing `prisma/schema.prisma`, PostgreSQL migrations, Supabase login, and production database are unchanged.

## Start local mode

Use Node.js 24.7 or newer for the built-in Argon2id implementation.

1. Copy `.env.local.example` to `.env.local`.
2. Run `npm install` to generate both Prisma clients.
3. Run `npm run db:validate:local`.
4. Run `npm run db:migrate:local` to create/apply the isolated SQLite migrations.
5. Run `npm run dev` and register a company administrator in CARBONA.

`LOCAL_DATABASE_URL=file:./local.db` is resolved relative to `prisma/local/schema.prisma`, so the file is `prisma/local/local.db`. Database files are ignored by Git. Prisma migration commands read this value from `.env.local`, `.env`, or the process environment.

`AUTH_MODE=local` selects SQLite for application data and local account auth. `AUTH_MODE=supabase` selects the existing PostgreSQL/Supabase flow; it is also the default when `AUTH_MODE` is absent. An unsupported value returns `AUTH_MODE_UNSUPPORTED`. There is no fallback between auth modes.

## Local account behavior

- Company registration creates an active company administrator and signs them in without email confirmation.
- Employee registration still requires a company invite. In local mode, a valid invite sets the password and activates the account without calling Supabase.
- Passwords are hashed with Argon2id. Existing `scrypt$` hashes are still verifiable for local SQLite compatibility.
- Login attempts are limited to 10 per 15 minutes per normalized email in the local database.
- Sessions use random opaque cookie tokens; SQLite stores only their SHA-256 hashes. Sessions expire, renew within the existing session window, and are deleted on logout.
- Cookies are HTTP-only, SameSite=Lax, and Secure in production. API mutations retain the existing same-origin CSRF checks.
- Email-based password reset is unavailable in local mode because no email provider is used. The reset endpoints return `LOCAL_PASSWORD_RESET_UNAVAILABLE` without contacting Supabase.

## Existing user and data strategy

The local database starts empty and never imports or changes PostgreSQL data automatically. This avoids overwriting production records and keeps user, company, and report ownership intact. If you intentionally import a reviewed local copy, preserve all company/user/report IDs and foreign-key relationships. Do not copy Supabase password credentials; imported identities with `authUserId` and no local `passwordHash` cannot log in until linked.

A signed-in company administrator can issue a one-use, 24-hour local link invitation with `POST /api/admin/employees/:id/local-link` for a non-inactive company user whose local password is unset. The target user uses the existing employee invitation form to choose a local password. The link keeps that user ID and report ownership, clears the stale `authUserId`, and does not call Supabase. For a company whose imported administrator cannot sign in yet, use a separately reviewed local-only bootstrap procedure before exposing that copy to users; there is no automatic email or email-only account claim.

## Switching modes safely

- Local development: `.env.local` has `AUTH_MODE=local` and `LOCAL_DATABASE_URL=file:./local.db`.
- Existing Supabase configuration: set `AUTH_MODE=supabase`, or leave it unset. Keep the existing `DATABASE_URL`, `DIRECT_URL`, Supabase keys, and production settings unchanged.
- Apply the PostgreSQL migrations only with the existing `db:migrate:deploy` command and approved production configuration. Local commands always use `prisma/local/schema.prisma` and `prisma/local/migrations`.

The local database contains only data created/imported in local mode. It is not synchronized to PostgreSQL or Supabase.
