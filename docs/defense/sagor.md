# sagor: কী বানালাম (প্রতি ফেজে ৩–৪ লাইন)

## Phase 1: Medicines
- ১৫টি generics (#16–#30), ৪৬টি বাংলাদেশি demo brands (`lastVerifiedAt = null`), ২৭টি `draft` interaction rules এবং নিরাপদ `seed_production`, `seed_dev`, `purge_test_data` বানানো হয়েছে (`packages/db/seed/sagor/`)।
- `compositionHash`-এ `g`/`mg`/`mcg` unit normalization যোগ করা হয়েছে (`--shared`), যাতে `0.5g == 500mg`, `0.05mg == 50mcg`, কিন্তু `50mcg != 50mg` ও `SR != IR` আলাদা থাকে।
- `/api/v1/medicines/search` এবং `/api/v1/medicines/:brandId/alternatives` API বানানো হয়েছে — এতে `Levothyroxine` (`is_nti = true`) ও `bottle`/`device` একক সাশ্রয়ের যোগফল থেকে বাদ যায় এবং **Test #3** (৬টি টেস্ট) পাস করেছে।
- `/medicines` পেজটি `theme.css` token, ৪টি UI state, `বাং|EN`, `A+`, NTI হলুদ সতর্কতা এবং mandatory disclaimer সহ বানানো হয়েছে।

## Phase 2: First deploy & admin catalog
- `/api/v1/health` (DB `SELECT 1` + worker heartbeat >5m হলে `503`) এবং `?probe=live` (`200 alive`) যাচাই করা হয়েছে।
- `/patients/:id/savings-summary` ও `/refill-list` API বানানো হয়েছে — এতে `patient.timezone` ধরে তারিখ ও `intervalDays` অনুযায়ী দৈনিক ডোজ হিসাব হয়, Admin `403` পায়, এবং `is_nti` ওষুধ মোট সাশ্রয় থেকে বাদ যায়।
- Admin catalog (`generics`, `brands`, `interactions`, `users`) API ও `/admin/catalog` পেজ বানানো হয়েছে: সক্রিয় শিডিউলের ব্র্যান্ড এডিটে `409 BRAND_IN_USE`, সেলফ/লাস্ট-অ্যাডমিন ডিঅ্যাক্টিভেশনে `400`, এবং পাসওয়ার্ড রিসেটে `token_version++` + `SECURITY_NOTICE` অ্যালার্ট তৈরি হয় (কোনো `passwordHash` বা রোগীর স্বাস্থ্যতথ্য অ্যাডমিন রেসপন্সে যায় না)।
- প্রথম live backend deploy সফল (`https://carehub-backend-feyd.onrender.com`): Supabase Session Pooler (`5432`), Render Free Docker (`openssl` fix সহ), `seed-live.mjs` (৩০ generics, ৭৯ brands, ২৭ draft rules, initial ADMIN) এবং UptimeRobot (`5 min`) যাচাইকৃত — `/api/v1/health` → `200 ok`, `db: ok`, `workerHeartbeatAgeSeconds: 2`।

## Phase 3: Worker engine & SSE
- Worker `interaction` job (`FOR UPDATE SKIP LOCKED` + `pg_try_advisory_xact_lock`) তৈরি হয়েছে: drug-drug interaction (`draft` ট্যাগসহ), ডুপ্লিকেট জেনেরিক (`Napa`+`Ace`), অ্যালার্জি, `end_date` অটো-কমপ্লিশন (`#7b`), এবং শিডিউল বন্ধ হলে অ্যালার্ট অটো-রিজলভ।
- ২-স্তরের এস্কেলেশন (`ATTENDANT` থাকলে `MISSED_L1` + `PRIMARY`-কে তাৎক্ষণিক `MISSED_INFO_PRIMARY` → সময় শেষে `MISSED_L2`) ও `REFILL` চেক (`refill_cycle` অনুযায়ী ১ বার) বানানো হয়েছে।
- `/api/v1/events` (one-time SSE token + ২৫ সেকেন্ড `: ping` + `LISTEN carehub_events`), ফ্রন্টএন্ড `useLiveEvents` (নতুন টোকেন দিয়ে backoff reconnect + ৩০ সেকেন্ড polling fallback), এবং Alerts API (`#41–#45`, revoked link-এ পুরোনো রোগীর অ্যালার্ট হাইড) বানানো হয়েছে; **Test #7b, #8a, #9** পাস করেছে।

## Phase 4: Caregiver hub
- `/notifications` পেজে live `useLiveEvents` সহ `RED`/`YELLOW`/`INFO` অ্যালার্ট, `সব পড়া হয়েছে`, `বুঝেছি` ও `সমাধান হয়েছে` অ্যাকশন যুক্ত হয়েছে।
- `/caregiver/dashboard` পেজে সংযুক্ত রোগীর তালিকা, মাসিক সাশ্রয় (`is_nti` হলুদ সতর্কতাসহ), ৭ দিনের রিফিল তালিকা ও রিস্টক, এবং নিরাপদ `switch-brand` মডাল (`stock_count` + `confirmed: true`) তৈরি হয়েছে।
- `/caregiver/patients/[id]` পেজে আজকের ডোজ ও জাকারিয়ার `PrescriptionWizard` ও `VitalsPanel` reusable component ব্যবহার করা হয়েছে (`FAMILY_VIEWER` শুধু পড়তে পারবে)।

## Phase 5: Admin ops & final
- `/admin/overview`, `/admin/data-quality`, `/admin/jobs` (strict whitelist — `result_json` বা `patient_id` নেই), `/admin/jobs/:id/retry`, `/admin/jobs/retry-failed`, `/admin/audit-logs` API ও `/admin` পেজ (KPI, Data Quality, Jobs Queue, Interaction Simulator, Audit Logs) বানানো হয়েছে; **Test #10** পাস করেছে।

## System Architecture Diagram
```mermaid
flowchart LR
  Browser["Next.js Frontend (Render Free)"] -->|"REST + Bearer JWT"| API["Express API (:4000)"]
  Browser -->|"SSE /events (30s one-time token)"| API
  API -->|"LISTEN/NOTIFY + Prisma"| DB[("PostgreSQL (Supabase :5432 Session Pooler)")]
  Worker["Worker Process (SKIP LOCKED + advisory lock)"] -->|"Prisma + Heartbeat"| DB
  Uptime["UptimeRobot (5 min)"] -->|"GET /api/v1/health"| API
```

## Core ER Diagram (Catalog, Alerts & Safety)
```mermaid
erDiagram
  User ||--o{ CaregiverLink : links
  User ||--o{ Schedule : owns
  User ||--o{ Alert : receives
  User ||--o{ PatientAllergy : has
  Generic ||--o{ BrandIngredient : composes
  Generic ||--o{ DrugInteraction : pairs
  Brand ||--o{ BrandIngredient : contains
  Brand ||--o{ Schedule : scheduled
  Schedule ||--o{ DoseLog : generates
  Schedule ||--o{ InteractionCheckJob : triggers
  DoseLog ||--o{ Alert : escalates
```
