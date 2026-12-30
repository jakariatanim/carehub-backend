# zakaria: কী বানালাম (প্রতি ফেজে ৩–৪ লাইন)


## Phase 0: Shared foundation
- CareHub-এর দুই repo-তেই (backend ও frontend) exact-version `package.json`, npm workspaces (`packages/db`, `backend`, `worker`), Docker Compose, Debian-slim `Dockerfile` ও `README.md` সেটআপ করেছি।
- Prisma 6 দিয়ে ১৭টি টেবিলের স্কিমা, হাতে লেখা `CHECK` constraint ও partial unique index-সহ migration এবং `composition_hash`, `createAlert`, `resolveAlerts`, `publishEvent`, `enqueueInteractionCheck`, `generateDoses` হেল্পার তৈরি করেছি।
- Express `app.ts`-এ API Contract অনুযায়ী ৬৮টি রুট স্টাব, `requireAuth`/`requireRole` সিকিউরিটি চেক, Worker-এ `LISTEN` reconnect ও ৩০-সেকেন্ড ক্রন লুপ এবং Vitest/Supertest টেস্ট যোগ করেছি।
- Next.js ফ্রন্টএন্ডে `theme.css` টোকেন, অফলাইন `@fontsource/hind-siliguri` ফন্ট, CSP হেডার, UI kit, `বাং | EN` ও `A+` টগল, ৪-বাটন বটম-ন্যাভ এবং ১৪টি পেজ স্টাব তৈরি করে `gate.mjs` PASS করিয়েছি।


## Phase 1: Auth & access
- `register`, `login`, `logout`, `me`, `change-password` ও `sse-token` API তৈরি করেছি; DB-ভিত্তিক `rate_limits` ও ৫ বার ভুল লগইনে ১৫ মিনিটের অ্যাকাউন্ট লকআউট যুক্ত করেছি।
- বাংলাদেশি (`01XXXXXXXXX`) ও আন্তর্জাতিক E.164 ফোন নরমালাইজেশন, `token_version` সেশন বাতিল এবং `must_change_password` সুরক্ষা চালু করেছি।
- ১৫টি generic ও ৩৩টি demo দামসহ brand-এর (`last_verified_at = null`) idempotent seed তৈরি করেছি (`packages/db/seed/zakaria/index.ts`)।
- `/`, `/login` ও `/register` পেজ বানিয়ে Test #1 (RBAC, lockout, `token_version`, `mustChangePassword`) ও `gate.mjs` PASS করিয়েছি।


## Phase 2: Care circle & settings
- `settings` (`GET/PATCH`), `patients` (`assisted-create`, `reset-pin`), `links` (`invites/generate`, `invites/redeem` ৫/১৫ মি. rate limit, `GET/PATCH/DELETE`), ও `allergies` (`GET/POST/DELETE`) API তৈরি করেছি।
- রোগীর `reset-pin`-এ `must_change_password = true`, `token_version++`, audit log ও `SECURITY_NOTICE` অ্যালার্ট যোগ করেছি এবং `ADMIN`-কে স্বাস্থ্যতথ্যে `403` রেখেছি।
- `/settings` পেজে প্রোফাইল, অ্যালার্ম সাউন্ড, জরুরি ফোন, ইনভাইট কোড তৈরি/যুক্ত, কেয়ার সার্কেল অনুমোদন, পাসওয়ার্ড পরিবর্তন ও লগআউট যুক্ত করেছি।
- Test #2 (E.164, assisted-create, reset-pin, invite rate limit) এবং `gate.mjs` (Test #1, #2, ও সাগরের #3 সহ) PASS করিয়েছি।


## Phase 3: Prescriptions & schedules
- `prescriptions` (`POST/GET/PATCH` ও `POST/GET /:id/image`) API বানিয়েছি; সার্ভারে `<= 500KB` সীমা, JPEG/PNG/WebP magic-bytes যাচাই ও `Cache-Control: private, no-store` চালু করেছি, এবং `ADMIN`-কে স্বাস্থ্যতথ্যে `403` রেখেছি।
- `schedules` (`GET/POST/PATCH`, `switch-brand`, `restock`) API ও `patient.timezone`-ভিত্তিক `dose-generator.ts` তৈরি করেছি; `PRN` আইসোলেশন, `version` অপ্টিমিস্টিক লক (`409 VERSION_CONFLICT`), এবং `confirmed: true` ও `stock_count`-সহ নিরাপদ ব্র্যান্ড সুইচ (পুরনো অ্যালার্ট `resolve` + কেবল `> now` ডোজ তৈরি) যুক্ত করেছি।
- ফ্রন্টএন্ডে ক্লায়েন্ট-সাইড `<= 300KB` ক্যানভাস ইমেজ কমপ্রেশন, পুনর্ব্যবহারযোগ্য `PrescriptionWizard` (`src/components/prescription/`), এবং `/patient/prescriptions` পেজ (`<AuthImage/>`, রিস্টক, স্টপ/চালু ও ব্র্যান্ড বদলানোর মডাল) তৈরি করেছি।
- Test #4 (প্রেসক্রিপশন/ছবি সিকিউরিটি, PRN আইসোলেশন, `409` লক, নিরাপদ ব্র্যান্ড সুইচ ও রিস্টক) এবং `gate.mjs` PASS করিয়েছি।
