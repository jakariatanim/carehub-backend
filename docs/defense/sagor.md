# sagor: কী বানালাম (প্রতি ফেজে ৩–৪ লাইন)

## Phase 1: Medicines
- ১৫টি generics (#16–#30), ৪৬টি বাংলাদেশি demo brands (`lastVerifiedAt = null`), ২৭টি `draft` interaction rules এবং নিরাপদ `seed_production`, `seed_dev`, `purge_test_data` বানানো হয়েছে (`packages/db/seed/sagor/`)।
- `compositionHash`-এ `g`/`mg`/`mcg` unit normalization যোগ করা হয়েছে (`--shared`), যাতে `0.5g == 500mg`, `0.05mg == 50mcg`, কিন্তু `50mcg != 50mg` ও `SR != IR` আলাদা থাকে।
- `/api/v1/medicines/search` এবং `/api/v1/medicines/:brandId/alternatives` API বানানো হয়েছে — এতে `Levothyroxine` (`is_nti = true`) ও `bottle`/`device` একক সাশ্রয়ের যোগফল থেকে বাদ যায় এবং **Test #3** (৬টি টেস্ট) পাস করেছে।
- `/medicines` পেজটি `theme.css` token, ৪টি UI state, `বাং|EN`, `A+`, NTI হলুদ সতর্কতা এবং mandatory disclaimer সহ বানানো হয়েছে।
