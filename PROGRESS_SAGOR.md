# Progress: Sagor (Domain 2)
Tick only verified items.

## Phase 1: Medicines (দিন ১)
- [x] [P0] next 15 generics + brands + 27 rules seed (draft); seed_production, seed_dev, purge_test_data in packages/db/seed/sagor
- [x] [P1] search + alternatives API (is_nti)
- [x] [P1] /medicines page
- [x] [P1] Test #3
- [x] `/medicines` Desktop
- [x] `/medicines` Mobile
- [x] `/medicines` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 2: First deploy & admin catalog (দিন ২)
- [x] [P0] /health (and ?probe=live) + first live backend deploy + Supabase + UptimeRobot
- [x] [P1] savings + refill-list API
- [x] [P1] admin generics/brands (409 BRAND_IN_USE)/interactions/users API
- [x] [P1] /admin/catalog page
- [x] `/admin/catalog` Desktop
- [x] `/admin/catalog` Mobile
- [x] `/admin/catalog` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 3: Worker engine & SSE (দিন ৩)
- [x] [P0] interaction/duplicate/allergy job (SKIP LOCKED + xact advisory lock)
- [x] [P0] two-level escalation, refill check, heartbeat
- [x] [P0] sse-token, /events, polling fallback, useLiveEvents
- [x] [P0] alerts API
- [x] [P0] Test #8a, #7b, #9 (needs Zakaria Z3)
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 4: Caregiver hub (দিন ৪)
- [x] [P0] /notifications page
- [x] [P0] /caregiver/dashboard (savings, refill list, switch modal)
- [x] [P0] /caregiver/patients/[id] (imports Zakaria components)
- [x] `/notifications` Desktop
- [x] `/notifications` Mobile
- [x] `/notifications` Tablet
- [x] `/caregiver/dashboard` Desktop
- [x] `/caregiver/dashboard` Mobile
- [x] `/caregiver/dashboard` Tablet
- [x] `/caregiver/patients/[id]` Desktop
- [x] `/caregiver/patients/[id]` Mobile
- [x] `/caregiver/patients/[id]` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)

## Phase 5: Admin ops & final (দিন ৪–৫)
- [x] [P1] overview, jobs, retry API + /admin page
- [x] [P1] Test #10
- [x] [P2] data quality, audit log UI, bulk retry, simulator UI
- [x] [P0] live demo script check (spec/11), ER + architecture diagram
- [x] `/admin` Desktop
- [x] `/admin` Mobile
- [x] `/admin` Tablet
- [x] Gate: gate.mjs PASS
- [x] Gate: security checklist (rule 03)
- [x] Gate: UI checklist (rule 04), A+, বাং|EN, disclaimers
- [x] Gate: defense note written, everything saved (git.mjs checks the PR merge at next start)
