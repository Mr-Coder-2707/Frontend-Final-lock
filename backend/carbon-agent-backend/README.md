# Carbo Guard

Carbo Guard uses Next.js for the user-facing application and FastAPI for the
company-scoped ingestion API. Supabase Auth manages user credentials and
sessions; FastAPI verifies access tokens and enforces company and role access.

## Environment

Copy the root `.env.example` to `.env.local` for FastAPI, and copy
`frontend/.env.example` to `frontend/.env.local` for Next.js. Keep local
environment files out of source control. The Supabase URL and publishable key
are public client configuration; do not put Supabase service-role keys or
database credentials in frontend environment variables.

The Supabase Auth project must allow the app's local and deployed redirect
URLs. User registration may require email confirmation depending on the
project's Supabase Auth settings; when confirmation is enabled, users sign in
after confirming before completing company onboarding.

## Run and test locally

Start FastAPI in one terminal:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

Start Next.js in a second terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Run backend tests from the repository root:

```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests -q
```
