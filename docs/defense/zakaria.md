# zakaria: কী বানালাম (প্রতি ফেজে ৩–৪ লাইন)


## Phase 0: Shared foundation
- CareHub-এর দুই repo-তেই (backend ও frontend) exact-version `package.json`, npm workspaces (`packages/db`, `backend`, `worker`), Docker Compose, Debian-slim `Dockerfile` ও `README.md` সেটআপ করেছি।
- Prisma 6 দিয়ে ১৭টি টেবিলের স্কিমা, হাতে লেখা `CHECK` constraint ও partial unique index-সহ migration এবং `composition_hash`, `createAlert`, `resolveAlerts`, `publishEvent`, `enqueueInteractionCheck`, `generateDoses` হেল্পার তৈরি করেছি।
- Express `app.ts`-এ API Contract অনুযায়ী ৬৮টি রুট স্টাব, `requireAuth`/`requireRole` সিকিউরিটি চেক, Worker-এ `LISTEN` reconnect ও ৩০-সেকেন্ড ক্রন লুপ এবং Vitest/Supertest টেস্ট যোগ করেছি।
- Next.js ফ্রন্টএন্ডে `theme.css` টোকেন, অফলাইন `@fontsource/hind-siliguri` ফন্ট, CSP হেডার, UI kit, `বাং | EN` ও `A+` টগল, ৪-বাটন বটম-ন্যাভ এবং ১৪টি পেজ স্টাব তৈরি করে `gate.mjs` PASS করিয়েছি।
