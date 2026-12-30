## ২. ৫টি বাধ্যতামূলক কারিগরি শর্ত ও টেক-স্ট্যাক যুক্তি

### ক. কমপ্লায়েন্স ম্যাট্রিক্স

| নং | বাধ্যতামূলক শর্ত | আমাদের চূড়ান্ত বাস্তবায়ন |
| :---: | :--- | :--- |
| **১** | ফ্রন্টএন্ড ও ব্যাকএন্ড সম্পূর্ণ আলাদা | ২টি সম্পূর্ণ আলাদা GitHub রিপো (`carehub-frontend` ও `carehub-backend`)। কোনো Next.js API Route বা rewrite প্রক্সি নেই; ব্রাউজার সরাসরি আলাদা Render Backend URL-এ কল করবে। |
| **২** | আলাদা ডেটাবেস ও সুশৃঙ্খল ডেটা মডেলিং | আলাদা PostgreSQL (লোকালে Docker কন্টেইনার, লাইভে Supabase) ও **১৭টি নরমালাইজড টেবিল** (Prisma মাইগ্রেশন, FK, `CHECK`, `UNIQUE`, Partial Unique Index ও `version` লক)। |
| **৩** | অথেনটিকেশন ও রোল-ভিত্তিক অ্যাক্সেস | নিজস্ব JWT (`Bearer`, `7d`) + `bcrypt` + `token_version` + DB `is_active`, ৩টি রোল (`PATIENT`, `CAREGIVER`, `ADMIN`), ৩-স্তরের কেয়ারগিভার পারমিশন ও প্রতিটি কলে `403` IDOR সুরক্ষা। |
| **৪** | স্বতন্ত্র সার্ভিস / ব্যাকগ্রাউন্ড প্রসেস | স্বতন্ত্র `worker/` প্রসেস (`pg LISTEN new_job` + ৩০ সেকেন্ড `node-cron` + Advisory Lock + `FOR UPDATE SKIP LOCKED`)। লোকালে আলাদা Docker কন্টেইনার এবং Render Free-তে একই কন্টেইনারে `bash` + `wait -n` দিয়ে দুটি আলাদা OS প্রসেস (`backend` ও `worker`)। ডোজ জেনারেশন, মিসড-ডোজ এস্কেলেশন, রিফিল ও ড্রাগ-ইন্টারঅ্যাকশন/ডুপ্লিকেট/অ্যালার্জি—সবই ওয়ার্কারে চলবে। |
| **৫** | থার্ড-পার্টি বা পেইড API ছাড়া লোকাল বিল্ড | কোনো Auth0/Firebase/Cloudinary/OCR/পেইড SMS/Web Push/লাইভ ড্রাগ API বা Google Fonts নেটওয়ার্ক কল নয়। `docker-compose.yml` ও Docker-ছাড়া ২-ধাপের রান গাইডে ১০০% লোকালি বিল্ড ও টেস্টযোগ্য। |

### খ. বিকল্প প্রযুক্তি কেন নিইনি (প্রেজেন্টেশন ডিফেন্সের জন্য)

| ক্ষেত্র | আমাদের পছন্দ | বাদ দেওয়া বিকল্প | কেন বাদ দিলাম |
| :--- | :--- | :--- | :--- |
| **ফ্রন্টএন্ড** | Next.js (App Router) + TypeScript + Tailwind CSS | সাধারণ React SPA / JS | রোল-ভিত্তিক রাউটিং, `next/font/local` অফলাইন বাংলা ফন্ট ও টাইপ-নিরাপদ বড় মাল্টি-রোল ড্যাশবোর্ডের জন্য। |
| **ব্যাকএন্ড ও ওয়ার্কার** | Node.js (Express + TypeScript + Prisma + `node-cron`) | Python (FastAPI) / Celery + Redis | ২ জনের ৫ দিনের স্প্রিন্টে ফ্রন্টএন্ড-ব্যাকএন্ড-ওয়ার্কার একই ভাষা (TypeScript) ও শেয়ার্ড `packages/db` রাখতে এবং Redis ব্রোকারের বাড়তি ঝামেলা এড়াতে। |
| **ডেটাবেস** | PostgreSQL + Prisma | SQLite / MongoDB | SQLite মাল্টি-প্রসেস রাইটে লক হয়; MongoDB-তে জটিল FK, `CHECK` কনস্ট্রেইন্ট ও অ্যাটমিক রিলেশনাল JOIN দুর্বল। |
| **রিয়েল-টাইম** | নিজস্ব SSE (`LISTEN/NOTIFY`) + ৩০ সেকেন্ড Polling ফলব্যাক | Socket.io / Web Push (VAPID) | একমুখী অ্যালার্টে Socket.io ওভারকিল; Web Push বাইরের ব্রাউজার পুশ সার্ভারে নির্ভর করে। Polling ফলব্যাক Render Free-তে SSE ড্রপ সামলায়। |
| **অথেনটিকেশন** | নিজস্ব `Bearer` JWT + `token_version` + DB `is_active` | Auth0 / Firebase / ক্রস-ডোমেইন Cookie | Auth0/Firebase শর্ত ৫ ভাঙে; Render-এর দুই আলাদা ডোমেইনে ক্রস-সাইট কুকি ও রিফ্রেশ রোটেশন বাগ-প্রবণ। `token_version` দিয়েই তাৎক্ষণিক ইনভ্যালিডেশন নিশ্চিত হয়। |
| **হোস্টিং** | Render Free (২ সার্ভিস) + Supabase (`5432`) + UptimeRobot | VPS / Vercel / Netlify / AWS | VPS অ্যাক্সেস নেই, Vercel/Netlify বাদ দেওয়া হয়েছে এবং AWS ক্রেডিট-কার্ড/জটিল; Render+Supabase ফ্রি টিয়ারে Docker ও PostgreSQL দ্রুত চলে। |
