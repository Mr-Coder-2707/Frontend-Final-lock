# Backend data and integration notes

The runnable Next.js API handlers are in `src/app/api/`. Prisma schema and
migrations remain in `prisma/`.

For local full-stack development, set `LOCAL_BACKEND_ENABLED=1`, point the
frontend adapters at `/api` and `/api/ai`, then run `pnpm run db:generate` and
`pnpm run db:push`. Static deployments still require a separately hosted
compatible API service. Keep `AUTH_SECRET`, `DATABASE_URL`, and any Gemini key
server-side.
