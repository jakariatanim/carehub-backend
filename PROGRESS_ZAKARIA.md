# Progress: Zakaria (Domain 1)
Tick only verified items.

## Phase 0: Shared foundation (দিন ১)
- [ ] [P0] Exact-version package.json in both repos (no create-next-app: folder not empty); ALL deps now; npm scripts typecheck, lint, test (vitest run --passWithNoTests), build
- [ ] [P0] npm workspaces: packages/db, backend, worker
- [ ] [P0] Prisma 6 schema: 17 tables + migration with raw-SQL CHECK and partial unique index; composition_hash helper + unit test
- [ ] [P0] docker-compose.yml (postgres + carehub_test db, migrate-seed, backend, worker), Dockerfile (debian slim, uses entrypoint.sh), non-Docker run steps in README
- [ ] [P0] app.ts with ALL module routers as stubs (68 routes per API_CONTRACT); working requireAuth/requireRole; error format; Helmet/CORS; Vitest+Supertest setup on TEST_DATABASE_URL
- [ ] [P0] worker index (LISTEN reconnect + 30s cron) with job stubs; shared helpers: createAlert, resolveAlerts, publishEvent, enqueueInteractionCheck, generateDoses
- [ ] [P0] Frontend: import theme.css, Tailwind tokens, local font from @fontsource (check ৳ glyph), layout, 4-button bottom nav per role, ui kit (button, card, input, modal, toast, skeleton, empty, error, disclaimer), <AuthImage/>, API client, CSP header
- [ ] [P0] folder layout exactly as docs/STRUCTURE.md; `node carehub-backend/scripts/local.mjs` works
- [ ] [P0] 14 page stubs; src/i18n/{index,zakaria,sagor}.ts; বাং|EN and A+ toggles; useLiveEvents stub in src/lib/sse
- [ ] [P0] gate.mjs passes and everything saved (then merge both PRs and tell Sagor: sync করো)
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 1: Auth & access (দিন ১)
- [ ] [P0] register, login, logout, me, change-password; lockout + rate_limits
- [ ] [P0] /, /login, /register pages
- [ ] [P0] 15 generics + brands seed in packages/db/seed/zakaria (demo prices)
- [ ] [P0] Test #1 (RBAC/IDOR/token_version)
- [ ] `/` Desktop
- [ ] `/` Mobile
- [ ] `/` Tablet
- [ ] `/login` Desktop
- [ ] `/login` Mobile
- [ ] `/login` Tablet
- [ ] `/register` Desktop
- [ ] `/register` Mobile
- [ ] `/register` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 2: Care circle & settings (দিন ২)
- [ ] [P0] assisted-create, reset-pin, invites, links, allergies, settings API
- [ ] [P0] /settings page
- [ ] [P1] Test #2 (E.164 + invite rate limit)
- [ ] [P0] First live frontend deploy (DEPLOY_GUIDE step 4)
- [ ] `/settings` Desktop
- [ ] `/settings` Mobile
- [ ] `/settings` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 3: Prescriptions & schedules (দিন ২)
- [ ] [P0] prescriptions + image API; client compression
- [ ] [P0] schedules CRUD, version lock, switch-brand, restock; dose generation on save
- [ ] [P0] Prescription wizard in src/components/prescription (reused by Sagor)
- [ ] [P0] /patient/prescriptions page
- [ ] [P0] Test #4
- [ ] `/patient/prescriptions` Desktop
- [ ] `/patient/prescriptions` Mobile
- [ ] `/patient/prescriptions` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 4: Doses & today (দিন ৩)
- [ ] [P0] doses API (taken/late/skipped/undo/PRN, 20-min guard)
- [ ] [P0] worker dose-generator, end_date completion, outage, cleanup
- [ ] [P0] /patient/today (alarm, emergency card, streak); chime sounds (team records 2 Bangla voice mp3)
- [ ] [P0] Test #5, #6, #8b
- [ ] `/patient/today` Desktop
- [ ] `/patient/today` Mobile
- [ ] `/patient/today` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 5: Vitals, history, summary card (দিন ৪)
- [ ] [P1] vitals API + VITAL_ALERT via createAlert; components in src/components/vitals
- [ ] [P1] /patient/history
- [ ] [P1] summary-card API + /patient/summary-card A4 print
- [ ] [P1] Test #7a
- [ ] `/patient/history` Desktop
- [ ] `/patient/history` Mobile
- [ ] `/patient/history` Tablet
- [ ] `/patient/summary-card` Desktop
- [ ] `/patient/summary-card` Mobile
- [ ] `/patient/summary-card` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 6: Live sync & final polish (দিন ৪–৫)
- [ ] [P1] patient pages use useLiveEvents (dose_updated)
- [ ] [P0] live frontend re-check after all merges
- [ ] [P0] clean-PC local run test (Docker and non-Docker), README, disclaimers
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)
