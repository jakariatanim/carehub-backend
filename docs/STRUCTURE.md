# Fixed layout (Phase 0 must create exactly this; hooks depend on it)
## carehub-backend (npm workspaces: backend, worker, packages/db)
- backend/src/{app.ts,index.ts,shared/,modules/<name>/}
  modules: auth links allergies settings patients prescriptions schedules doses vitals summary-card health sse medicines savings refill alerts admin
- worker/src/{index.ts,jobs/<name>/}: dose-generator outage cleanup interaction escalation refill heartbeat
- backend/tests/{zakaria,sagor}/, worker/tests/{zakaria,sagor}/
- packages/db/{prisma/schema.prisma,prisma/migrations/,src/,seed/{zakaria,sagor}/}
- build output: backend/dist/index.js, worker/dist/index.js (entrypoint.sh uses these)
- docker-compose.yml services: postgres (healthcheck; init script also creates carehub_test), migrate-seed, backend, worker
- root scripts: dev, build, typecheck, lint, test, db:setup (generate + migrate deploy + seed dev), seed:production (idempotent)
- tests set DATABASE_URL=TEST_DATABASE_URL and abort unless host is localhost/postgres
## carehub-frontend (Next.js App Router, no route groups)
- src/app/{page.tsx,login,register,settings,medicines,notifications,admin,admin/catalog}
- src/app/patient/{today,prescriptions,history,summary-card}
- src/app/caregiver/{dashboard,patients/[id]}
- src/components/{ui,prescription,vitals,patient,caregiver,medicines,alerts,admin}
- src/{i18n,lib,lib/sse,styles/theme.css}, tests/{zakaria,sagor}/, public/{logo.svg,sounds/}
- scripts: dev, build, start, typecheck, lint, test (vitest run --passWithNoTests)
