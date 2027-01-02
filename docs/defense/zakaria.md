# zakaria: কী বানালাম (প্রতি ফেজে ৩–৪ লাইন)


## Phase 0: Shared foundation
- CareHub-এর দুই repo-তেই (backend ও frontend) exact-version `package.json`, npm workspaces (`packages/db`, `backend`, `worker`), Docker Compose, Debian-slim `Dockerfile` ও `README.md` সেটআপ করেছি।
- Prisma 6 দিয়ে ১৭টি মূল টেবিলের স্কিমা (পরে password reset OTP, push subscription ও profile avatar যোগ হয়ে এখন ২০টি টেবিল), হাতে লেখা `CHECK` constraint ও partial unique index-সহ migration এবং `composition_hash`, `createAlert`, `resolveAlerts`, `publishEvent`, `enqueueInteractionCheck`, `generateDoses` হেল্পার তৈরি করেছি।
- Express `app.ts`-এ API Contract অনুযায়ী ৬৮টি রুট স্টাব, `requireAuth`/`requireRole` সিকিউরিটি চেক, Worker-এ `LISTEN` reconnect ও ৩০-সেকেন্ড ক্রন লুপ এবং Vitest/Supertest টেস্ট যোগ করেছি।
- Next.js ফ্রন্টএন্ডে `theme.css` টোকেন, অফলাইন `@fontsource/inter` ও লোকাল বাংলা ফন্ট (`Bornomala`, `Li Ador Noirrit`), CSP হেডার, UI kit, `বাং | EN` ও `A+` টগল, বটম-ন্যাভ এবং ১৪টি পেজ স্টাব তৈরি করে `gate.mjs` PASS করিয়েছি।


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


## Phase 4: Doses & today
- `doses` API (`GET /patients/:id/doses/today`, `PATCH /doses/:id/status`, `POST /doses/prn`, `GET /patients/:id/doses/history`) বানিয়েছি; ২০-মিনিটের ডাবল-ট্যাপ গার্ড (`409 DOUBLE_TAP_GUARD`), `taken`/`taken_late`/`skipped`/`undo` স্টেট মেশিন, `stockDeducted` নির্ভুল রিফান্ড (no free-pill bug), ও `dose_updated` SSE ইভেন্ট যুক্ত করেছি।
- Worker-এর তিনটি জব তৈরি করেছি: `dose-generator` (`pg_try_advisory_xact_lock`, `end_date` অটো-কমপ্লিশন ও `patient.timezone`-ভিত্তিক রোলিং ডোজ), `outage` (>২ ঘণ্টা পর `missed` + রোগীপ্রতি একটি `OUTAGE_SUMMARY`), এবং `cleanup` (মেয়াদোত্তীর্ণ `rate_limits` ডিলিট)।
- `/patient/today` পেজে আজকের অগ্রগতি, স্ট্রিক, `জরুরি কার্ড` মডাল, `PRN` রেকর্ড, ২০-মিনিট গার্ড মডাল, স্কিপ-কারণ মডাল ও অফলাইন Web Audio অ্যালার্ম (`carehub_ringed_doses`) যুক্ত করেছি।
- Tests #5, #6, #8b, `gate.mjs` এবং `/patient/today`-এর Desktop/Mobile/Tablet ব্রাউজার QA সবই PASS করেছে।


## Phase 5: Vitals, history, summary card
- `vitals` API (`POST/GET /patients/:id/vitals`) তৈরি করেছি; BP (`>=160/100` বা `<=90`) ও সুগার (`<3.9` বা `>=14.0`) ডেঞ্জার থ্রেশহোল্ডে `isAbnormal = true` ও রোগী + অনুমোদিত কেয়ারগিভারদের কাছে `createAlert` দিয়ে `VITAL_ALERT` পাঠায়; `FAMILY_VIEWER` ও `ADMIN`-কে রাইটে `403` রেখেছি।
- `summary-card` API (`GET /patients/:id/summary-card?days=30`) বানিয়েছি যেখানে রোগীর তথ্য, অ্যালার্জি, সক্রিয় ওষুধ, Adherence %, `skip_reason` অ্যাগ্রিগেশন ও গত ১৪ দিনের Vitals ট্রেন্ড একসাথে আসে।
- পুনর্ব্যবহারযোগ্য `<VitalsPanel />` (`src/components/vitals/`), `/patient/history` পেজ (`7d`/`30d` ফিল্টার) ও A4 প্রিন্ট-বান্ধব `/patient/summary-card` পেজ তৈরি করেছি।
- Test #7a, `gate.mjs`, এবং উভয় পেজের Desktop/Mobile/Tablet ব্রাউজার QA (`0` scroll, `0` console error) PASS করেছে।


## Phase 6: Live sync & final polish
- `/patient/today`, `/patient/history` ও `/patient/prescriptions` পেজে শেয়ার্ড `useLiveEvents` হুক (`dose_updated`, `vitals_updated`) যুক্ত করেছি; ফলে কেয়ারগিভার কোনো ডোজ বা Vitals আপডেট করলে রোগীর স্ক্রিন সাথে সাথেই রিফ্রেশ হবে।
- দুই repo-তেই `gate.mjs` (typecheck, lint, test, build ও XSS/LF/secret scan) পুনরায় **PASS** করেছে।
- বাকি দুটি ম্যানুয়াল আইটেম (`live frontend re-check after all merges` ও `clean-PC local run test`) সাগরের সব মার্জ ও লাইভ ডিপ্লয়ের পর করার জন্য `[ ]` অবস্থায় রাখা হয়েছে।
- **ডাটাবেস-ভিত্তিক প্রোফাইল ছবি (`user_avatars`):** সব ডিভাইসে ছবি দেখাতে `localStorage` বাদ দিয়ে `user_avatars` টেবিল ও `PUT/POST/GET/DELETE /api/v1/settings/avatar` (+ অনুমোদিত লিংকড ইউজারের জন্য `GET /:userId`) বানিয়েছি; ক্লায়েন্টে `<=300KB` কম্প্রেশন, সার্ভারে `<=500KB` সীমা, PNG/JPEG/WebP magic-bytes যাচাই ও `Cache-Control: private, no-store` চালু আছে।
- **ইন্টারঅ্যাকশন সতর্কতা ব্যানার (`/patient/today`):** `/api/v1/alerts` থেকে রোগীর অসমাধানকৃত `INTERACTION`, `ALLERGY` ও `DUPLICATE_GENERIC` অ্যালার্ট পড়ে পেজের উপরে লাল/হলুদ সতর্কতা ব্যানার (মেডিকেল ডিসক্লেমার ও `/notifications` লিংকসহ) দেখানো হচ্ছে।
