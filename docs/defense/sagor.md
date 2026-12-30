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
