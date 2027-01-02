# Progress: Zakaria (Domain 1)
Tick only verified items.

## Phase 0: Shared foundation (দিন ১)
- [x] [P0] Exact-version package.json in both repos (no create-next-app: folder not empty); ALL deps now; npm scripts typecheck, lint, test (vitest run --passWithNoTests), build
- [x] [P0] npm workspaces: packages/db, backend, worker
- [x] [P0] Prisma 6 schema: 17 tables + migration with raw-SQL CHECK and partial unique index; composition_hash helper + unit test
- [x] [P0] docker-compose.yml (postgres + carehub_test db, migrate-seed, backend, worker), Dockerfile (debian slim, uses entrypoint.sh), non-Docker run steps in README
- [x] [P0] app.ts with ALL module routers as stubs (68 routes per API_CONTRACT); working requireAuth/requireRole; error format; Helmet/CORS; Vitest+Supertest setup on TEST_DATABASE_URL
- [x] [P0] worker index (LISTEN reconnect + 30s cron) with job stubs; shared helpers: createAlert, resolveAlerts, publishEvent, enqueueInteractionCheck, generateDoses
- [x] [P0] Frontend: import theme.css, Tailwind tokens, local font from @fontsource (check ৳ glyph), layout, 4-button bottom nav per role, ui kit (button, card, input, modal, toast, skeleton, empty, error, disclaimer), <AuthImage/>, API client, CSP header
- [x] [P0] folder layout exactly as docs/STRUCTURE.md; `node carehub-backend/scripts/local.mjs` works
- [x] [P0] 14 page stubs; src/i18n/{index,zakaria,sagor}.ts; বাং|EN and A+ toggles; useLiveEvents stub in src/lib/sse
- [x] [P0] gate.mjs passes and everything saved (then merge both PRs and tell Sagor: sync করো)
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 1: Auth & access (দিন ১)
- [x] [P0] register, login, logout, me, change-password; lockout + rate_limits
- [x] [P0] /, /login, /register pages
- [x] [P0] 15 generics + brands seed in packages/db/seed/zakaria (demo prices)
- [x] [P0] Test #1 (RBAC/IDOR/token_version)
- [x] `/` Desktop
- [x] `/` Mobile
- [x] `/` Tablet
- [x] `/login` Desktop
- [x] `/login` Mobile
- [x] `/login` Tablet
- [x] `/register` Desktop
- [x] `/register` Mobile
- [x] `/register` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 2: Care circle & settings (দিন ২)
- [x] [P0] assisted-create, reset-pin, invites, links, allergies, settings API
- [x] [P0] /settings page
- [x] [P1] Test #2 (E.164 + invite rate limit)
- [x] [P0] First live frontend deploy (DEPLOY_GUIDE step 4) — live and verified on Render (`carehub-bd.onrender.com`)
- [x] `/settings` Desktop
- [x] `/settings` Mobile
- [x] `/settings` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 3: Prescriptions & schedules (দিন ২)
- [x] [P0] prescriptions + image API; client compression
- [x] [P0] schedules CRUD, version lock, switch-brand, restock; dose generation on save
- [x] [P0] Prescription wizard in src/components/prescription (reused by Sagor)
- [x] [P0] /patient/prescriptions page
- [x] [P0] Test #4
- [x] `/patient/prescriptions` Desktop
- [x] `/patient/prescriptions` Mobile
- [x] `/patient/prescriptions` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 4: Doses & today (দিন ৩)
- [x] [P0] doses API (taken/late/skipped/undo/PRN, 20-min guard)
- [x] [P0] worker dose-generator, end_date completion, outage, cleanup
- [x] [P0] /patient/today (alarm, emergency card, streak); chime sounds (team records 2 Bangla voice mp3)
- [x] [P0] Test #5, #6, #8b
- [x] `/patient/today` Desktop
- [x] `/patient/today` Mobile
- [x] `/patient/today` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 5: Vitals, history, summary card (দিন ৪)
- [x] [P1] vitals API + VITAL_ALERT via createAlert; components in src/components/vitals
- [x] [P1] /patient/history
- [x] [P1] summary-card API + /patient/summary-card A4 print
- [x] [P1] Test #7a
- [x] `/patient/history` Desktop
- [x] `/patient/history` Mobile
- [x] `/patient/history` Tablet
- [x] `/patient/summary-card` Desktop
- [x] `/patient/summary-card` Mobile
- [x] `/patient/summary-card` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 6: Live sync & final polish (দিন ৪–৫)
- [x] [P1] patient pages use useLiveEvents (dose_updated)
- [x] [P1] cross-device DB profile avatars (`user_avatars` migration, `PUT/POST/GET/DELETE /api/v1/settings/avatar` + `GET /:userId` RBAC, magic bytes, <=500KB server / <=300KB client, `localStorage` removed)
- [x] [P1] `/patient/today` unresolved `INTERACTION` / `ALLERGY` / `DUPLICATE_GENERIC` safety banner (RED/YELLOW + medical disclaimer + `/notifications` link; verified API & auth-gate responsive viewports)
- [x] [P0] live frontend re-check after all merges — verified public pages (`/`, `/login`, `/register`, `/medicines`, `/faq`), WebP assets, `favicon.ico` 200, live backend API 200, `A+`, `বাং|EN`, AuthGates (0 console/network errors)
- [ ] [P0] clean-PC local run test (Docker and non-Docker), README, disclaimers
- [x] Gate: gate.mjs PASS (all 13 backend test files / 59 tests & frontend `audit-smoke.test.ts` 6/6 pass; verified typecheck, lint, build & XSS/LF/secret scan on both repos)
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)
