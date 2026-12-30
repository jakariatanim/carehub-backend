# Plan: Sagor (Domain 2)
Read only the current phase. spec = docs/spec/NN-*.md (open only what you need). Order P0 → P1 → P2.
Start: git.mjs start <N>. Phase 0 must be merged first.

## Phase 1: Medicines (দিন ১)
spec: 07 (6,7), 09
- [P0] next 15 generics + brands + 27 rules seed (draft); seed_production, seed_dev, purge_test_data in packages/db/seed/sagor
- [P1] search + alternatives API (is_nti)
- [P1] /medicines page
- [P1] Test #3
pages (Desktop→Mobile→Tablet): /medicines

## Phase 2: First deploy & admin catalog (দিন ২)
spec: 03,06 + DEPLOY_GUIDE
- [P0] /health (and ?probe=live) + first live backend deploy + Supabase + UptimeRobot
- [P1] savings + refill-list API
- [P1] admin generics/brands (409 BRAND_IN_USE)/interactions/users API
- [P1] /admin/catalog page
pages (Desktop→Mobile→Tablet): /admin/catalog

## Phase 3: Worker engine & SSE (দিন ৩)
spec: 07 (4,10,12,13)
- [P0] interaction/duplicate/allergy job (SKIP LOCKED + xact advisory lock)
- [P0] two-level escalation, refill check, heartbeat
- [P0] sse-token, /events, polling fallback, useLiveEvents
- [P0] alerts API
- [P0] Test #8a, #7b, #9 (needs Zakaria Z3)

## Phase 4: Caregiver hub (দিন ৪)
spec: 04,07
- [P0] /notifications page
- [P0] /caregiver/dashboard (savings, refill list, switch modal)
- [P0] /caregiver/patients/[id] (imports Zakaria components)
pages (Desktop→Mobile→Tablet): /notifications, /caregiver/dashboard, /caregiver/patients/[id]

## Phase 5: Admin ops & final (দিন ৪–৫)
spec: 04,07 (16), 11
- [P1] overview, jobs, retry API + /admin page
- [P1] Test #10
- [P2] data quality, audit log UI, bulk retry, simulator UI
- [P0] live demo script check (spec/11), ER + architecture diagram
pages (Desktop→Mobile→Tablet): /admin
