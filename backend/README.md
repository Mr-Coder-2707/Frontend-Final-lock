# Backend data and integration notes

The runnable Next.js API handlers are in `src/app/api/`. Prisma schema and
PostgreSQL migrations remain in `prisma/`.

For local full-stack development, point the frontend adapters at `/api` and
`/api/ai`, then run `pnpm run db:generate` and
`pnpm run db:push`. Static deployments still require a separately hosted
compatible API service. Use a Supabase PostgreSQL connection for account
profiles, keep `AUTH_SECRET`, `DIRECT_URL`, `DATABASE_URL`, `SUPABASE_SECRET_KEY`,
and any Gemini key server-side.
