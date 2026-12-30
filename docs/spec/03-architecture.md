## ৩. সিস্টেম আর্কিটেকচার, ২-রিপো স্ট্রাকচার, হোস্টিং ও নিরাপত্তা

### ক. আর্কিটেকচার ফ্লো (Render Free + Supabase Session Pooler)

```text
[ ব্রাউজার: Next.js Frontend | রিপো ১: carehub-frontend (Render Web Service #1) ]
   │
   ├── (১) সরাসরি REST API কল (Authorization: Bearer JWT) + <AuthImage/> Blob লোডার
   ├── (২) SSE স্ট্রিম (/api/v1/events?token=30s_once) + ড্রপ হলে ৩০ সেকেন্ড Polling ফলব্যাক
   └── (৩) লোকাল হাইব্রিড অ্যালার্ম (localStorage: carehub_doses_${userId} + public/sounds/*.mp3)
           │
           ▼ (Render Web Service #2 — 512MB RAM Docker Container | entrypoint.sh + wait -n)
  ┌────────────────────────────────────────────┬────────────────────────────────────────────┐
  │ OS প্রসেস #1: Express + TS API (:4000)      │ OS প্রসেস #2: স্বতন্ত্র Worker (worker/)     │
  │ • JWT + token_version + is_active যাচাই     │ • pg LISTEN new_job + 30s node-cron        │
  │ • Map<userId, Set<Res>> (Instant SSE Close)│ • Advisory Lock + FOR UPDATE SKIP LOCKED   │
  │ • 30s ইন-মেমোরি sse-token + : ping (25s)    │ • Dose Gen, Escalation, Interaction, Refill│
  │ • GET /api/v1/health (DB + Heartbeat >5m=503)│ • Worker Heartbeat Update + Hourly Cleanup │
  └──────────────────────┬─────────────────────┴──────────────────────┬─────────────────────┘
                         └────────────────────► [ PostgreSQL ] ◄──────┘
                 (লোকালে Docker :5432 | লাইভে Supabase Shared Pooler Session Mode :5432)
                         ▲
         [ ফ্রি UptimeRobot: প্রতি ৫ মিনিটে Frontend ও Backend /api/v1/health পিং ]
```

### খ. দুইটি আলাদা গিটহাব রিপোজিটরি স্ট্রাকচার

* **রিপো ১: `carehub-frontend/`**
  * `src/app/` — Next.js App Router (১৪টি পেজ), `src/components/` (`<AuthImage/>`, শেয়ার্ড কার্ড/মডাল/বটম-ন্যাভ), `src/lib/` (API ক্লায়েন্ট, SSE+Polling হুক, `translations.ts`, ইমেজ ক্লায়েন্ট-কম্প্রেশন হেল্পার)।
  * `src/fonts/*.woff2` — অফলাইন বাংলা ও ইংরেজি ফন্ট (`next/font/local`, `৳` গ্লিফ ভেরিফায়েড; `Li Ador Noirrit` ব্যবহারের আগে পাবলিক রিপো লাইসেন্স যাচাই বাধ্যতামূলক, নইলে কেবল `HindSiliguriFixed` ও সিস্টেম ফন্ট)।
  * `public/sounds/` — ৪টি লোকাল MP3 (`soft_chime.mp3`, `classic_bell.mp3`, `voice_bn_reminder.mp3`, `voice_bn_water.mp3`)।
  * `API_CONTRACT.md` (লকড ব্রিজ), `.agent/` (শেয়ার্ড Antigravity Harness), `.env.example`, `README.md`।
* **রিপো ২: `carehub-backend/`**
  * `package.json` — `npm workspaces: ["packages/db", "backend", "worker"]`।
  * `packages/db/` — `@carehub/db` Prisma schema (১৭ টেবিল), migrations, ক্যানোনিকাল `composition_hash` হেল্পার, `seed_production.ts`, `seed_dev.ts` (মিসড ডোজসহ ডেমো ডেটা) ও `purge_test_data.ts`।
  * `backend/` — Express + TypeScript + Zod + Helmet + SSE + `/api/v1/health` + Vitest/Supertest টেস্ট।
  * `worker/` — স্বতন্ত্র `LISTEN` + ৩০ সেকেন্ড `cron` + জব প্রসেসর + অটো-রিকানেক্ট লুপ।
  * `entrypoint.sh` (**Bash `#!/usr/bin/env bash` এবং LF line ending** বাধ্যতামূলক): প্রথমে `npx prisma migrate deploy`, এরপর `node backend/dist/index.js &` এবং `node worker/dist/index.js &`, শেষে `wait -n` (যে কোনো একটি প্রসেস বন্ধ হলে কন্টেইনার রিস্টার্ট হবে)।
  * `Dockerfile`, `docker-compose.yml` (লোকালে `postgres`, `migrate-seed`, `backend`, `worker`), `.agent/` (শেয়ার্ড Antigravity Harness), `.env.example`, `README.md`।

### গ. Render Free + Supabase সংযোগ, Keep-Alive ও `.env.example`

* **Supabase Session Pooler (`5432`):** Supabase ফ্রি প্ল্যানের Direct connection IPv6 হওয়ায় Render থেকে কাজ করে না; আবার Transaction Mode (`6543`) `LISTEN/NOTIFY` ও Advisory Lock সাপোর্ট করে না। তাই `DATABASE_URL` ও মাইগ্রেশন দুটোতেই **Shared Pooler Session Mode (পোর্ট `5432`)** ব্যবহার করা হবে।
* **LISTEN অটো-রিকানেক্ট:** `backend/` ও `worker/`-এর `pg.Client LISTEN` কানেকশনে `error`/`end` এক্সপোনেনশিয়াল ব্যাকঅফ রিকানেক্ট ও প্রতি ৪৫ সেকেন্ডে `SELECT 1` হার্টবিট থাকবে।
* **Keep-Alive ও `503` হেলথ চেক:** `GET /api/v1/health` DB `SELECT 1` এবং `worker_heartbeats.last_heartbeat_at` যাচাই করবে; হার্টবিট **৫ মিনিটের বেশি পুরোনো হলে `503 Service Unavailable`** ফেরত দেবে। `UptimeRobot` প্রতি ৫ মিনিটে পিং করে Render Free-কে জাগিয়ে রাখবে।
* **অথেনটিকেশন ও নিরাপত্তা:**
  * প্রতিটি প্রাইভেট কলে `requireAuth` মিডলওয়্যার JWT যাচাইয়ের পাশাপাশি DB থেকে `is_active`, `token_version` এবং `must_change_password` চেক করবে (`must_change_password = true` থাকলে `change-password` ও `logout` ছাড়া সব এন্ডপয়েন্ট `403`)।
  * লগআউট, পাসওয়ার্ড পরিবর্তন, কেয়ারগিভার PIN রিসেট বা অ্যাডমিন রিসেটে `token_version += 1` হয়ে পুরনো সব টোকেন তাৎক্ষণিক বাতিল হবে।
  * `helmet`, স্ট্রিক্ট CORS (`FRONTEND_ORIGIN`), `dangerouslySetInnerHTML` নিষিদ্ধ (XSS প্রতিরোধ), `rate_limits` টেবিলে লগইন/ইনভাইট/রেজিস্টার রেট-লিমিট, এবং ছবিতে `Cache-Control: private, no-store`।
* **রিপোভিত্তিক `.env.example`:**
  * *Backend:* `DATABASE_URL` (Session Pooler `5432`), `JWT_SECRET`, `INVITE_HMAC_SECRET`, `JWT_TTL=7d`, `APP_ENV`, `FRONTEND_ORIGIN`, `PORT=4000`, `FIRST_ADMIN_PHONE`, `FIRST_ADMIN_PASSWORD`।
  * *Frontend:* `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_NAME=CareHub`।
