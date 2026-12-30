# CareHub Backend

CareHub API, background worker, and Prisma 6 database schema (`packages/db`).

## Local Setup (with Docker)
From the parent `CareHub/` folder:
```bash
node carehub-backend/scripts/local.mjs
npm run dev:backend   # inside carehub-backend/
npm run dev:worker    # inside carehub-backend/ (second terminal)
```

## Local Setup (without Docker)
1. Install PostgreSQL 16 locally and create two databases: `carehub` and `carehub_test`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `TEST_DATABASE_URL` to your local PostgreSQL.
3. Run:
   ```bash
   npm ci
   npm run db:setup
   npm run dev:backend
   npm run dev:worker
   ```

## Scripts
- `npm run typecheck` — TypeScript check across all workspaces
- `npm run lint` — ESLint check
- `npm test` — Vitest test runner (uses `TEST_DATABASE_URL` on localhost/postgres only)
- `npm run build` — Generates Prisma Client and compiles `packages/db`, `backend`, `worker`
- `npm run db:setup` — Generates Prisma Client, runs migrations, seeds dev baseline
- `npm run seed:production` — Idempotent production seed
