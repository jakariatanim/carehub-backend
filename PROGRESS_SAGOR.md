# Progress: Sagor (Domain 2)
Tick only verified items.

## Phase 1: Medicines (দিন ১)
- [x] [P0] next 15 generics + brands + 27 rules seed (draft); seed_production, seed_dev, purge_test_data in packages/db/seed/sagor
- [x] [P1] search + alternatives API (is_nti)
- [x] [P1] /medicines page
- [x] [P1] Test #3
- [ ] `/medicines` Desktop
- [ ] `/medicines` Mobile
- [ ] `/medicines` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 2: First deploy & admin catalog (দিন ২)
- [ ] [P0] /health (and ?probe=live) + first live backend deploy + Supabase + UptimeRobot
- [ ] [P1] savings + refill-list API
- [ ] [P1] admin generics/brands (409 BRAND_IN_USE)/interactions/users API
- [ ] [P1] /admin/catalog page
- [ ] `/admin/catalog` Desktop
- [ ] `/admin/catalog` Mobile
- [ ] `/admin/catalog` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 3: Worker engine & SSE (দিন ৩)
- [ ] [P0] interaction/duplicate/allergy job (SKIP LOCKED + xact advisory lock)
- [ ] [P0] two-level escalation, refill check, heartbeat
- [ ] [P0] sse-token, /events, polling fallback, useLiveEvents
- [ ] [P0] alerts API
- [ ] [P0] Test #8a, #7b, #9 (needs Zakaria Z3)
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 4: Caregiver hub (দিন ৪)
- [ ] [P0] /notifications page
- [ ] [P0] /caregiver/dashboard (savings, refill list, switch modal)
- [ ] [P0] /caregiver/patients/[id] (imports Zakaria components)
- [ ] `/notifications` Desktop
- [ ] `/notifications` Mobile
- [ ] `/notifications` Tablet
- [ ] `/caregiver/dashboard` Desktop
- [ ] `/caregiver/dashboard` Mobile
- [ ] `/caregiver/dashboard` Tablet
- [ ] `/caregiver/patients/[id]` Desktop
- [ ] `/caregiver/patients/[id]` Mobile
- [ ] `/caregiver/patients/[id]` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 5: Admin ops & final (দিন ৪–৫)
- [ ] [P1] overview, jobs, retry API + /admin page
- [ ] [P1] Test #10
- [ ] [P2] data quality, audit log UI, bulk retry, simulator UI
- [ ] [P0] live demo script check (spec/11), ER + architecture diagram
- [ ] `/admin` Desktop
- [ ] `/admin` Mobile
- [ ] `/admin` Tablet
- [ ] Gate: gate.mjs PASS
- [ ] Gate: security checklist (rule 03)
- [ ] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [ ] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)
