# Code Standards

## Python / FastAPI

- Use FastAPI for backend APIs.
- Keep database operations in pipeline/repository services, not route handlers.
- Use explicit dependency functions for authentication and tenant resolution.
- Validate external input at the API boundary.
- Use SQL migrations for schema changes.
- Never log bearer tokens, credentials, or uploaded file contents.
- Verify Supabase bearer tokens server-side before resolving the stored user
  profile. Never accept a client-supplied company ID or role for authorization.
- Apply company scope and role checks in FastAPI dependencies for every
  protected route.
- Store invitation-code hashes, never raw invitation codes; consume uses in the
  same database transaction that creates an employee profile.

## TypeScript / Next.js
- Keep strict TypeScript enabled.
- Use the Supabase browser client for sign-in/session management and attach its
  access token to every protected FastAPI request.
- Treat browser role and company values as presentation state only; FastAPI is
  authoritative for authorization and tenant scope.
- Keep API response types explicit and avoid `any`.

## File Organization

- `backend/main.py` — FastAPI application and routes.
- `backend/authentication.py` — Supabase identity verification, company
  profiles, invitations, and role/tenant dependencies.
- `backend/pipeline.py` — ingestion validation, deduplication, and storage.
- `backend/migrations/` — SQL schema migrations, including company/auth tables.
- `backend/tests/` — backend tests.
- `frontend/lib/` — Supabase client and typed API helpers.
