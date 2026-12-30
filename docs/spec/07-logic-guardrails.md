## ৭. চূড়ান্ত কোর লজিক, স্টেট মেশিন ও ১৭টি বাগ-প্রুফ গার্ডরেইল

### ক. Taken / Skipped / Undo স্টেট মেশিন

| বর্তমান অবস্থা | ইভেন্ট | নতুন অবস্থা | `previous_status` | স্টক ও অ্যালার্ট আচরণ |
| :--- | :--- | :--- | :--- | :--- |
| `pending` | `taken` | `taken` | `pending` | `stock_deducted = min(stock_count, dosage_qty)` (স্টক না রাখলে `0`)। |
| `missed` | `taken_late` | `taken_late` | `missed` | স্টক কমবে; সংশ্লিষ্ট `MISSED_L1`/`L2` অ্যালার্ট `resolved_at` হবে ও `TAKEN_LATE` নোটিশ যাবে। |
| `pending` | `skipped` | `skipped` | `pending` | `skip_reason` সেভ হবে; স্টক কমবে না। |
| `taken` / `taken_late` | `undo` (`<= 24h`) | `previous_status` | `NULL` | ঠিক `stock_deducted` পরিমাণ ফেরত যোগ হবে ("ফ্রি পিল" বাগ নয়); `previous_status = 'missed'` হলে অ্যালার্ট পুনরায় খুলবে। |
| `PRN` (`taken`) | `undo` (`<= 24h`) | `cancelled` | `taken` | `stock_deducted` ফেরত যোগ হবে। |
| `taken` | পুনরায় `taken` | `taken` (অপরিবর্তিত) | — | Idempotent (`already_taken`), স্টক আর কমবে না। |

### খ. ১৭টি বাগ-প্রুফ কোড গার্ডরেইল

1. **`<AuthImage/>` ও `<= 300KB` ক্লায়েন্ট কম্প্রেশন:** আপলোডের আগে ব্রাউজারে `canvas` দিয়ে ছবি `<= 300KB` WebP/JPEG-এ কমপ্রেস হবে (সার্ভারে কঠোর `500KB` সীমা, যাতে Render `512MB` RAM ও Supabase `500MB` কোটা নিরাপদ থাকে)। দেখানোর সময় `fetch()` + `URL.createObjectURL()` ও আনমাউন্টে `revokeObjectURL()`।
2. **টাইমজোন গোল্ডেন রুল:** `schedules.time_slots` সর্বদা `patient.timezone` নির্দেশ করবে (কেয়ারগিভারের নয়)। ওয়ার্কার `luxon` বা `date-fns-tz` দিয়ে UTC-তে কনভার্ট করে `আজ + ২ দিন` পর্যন্ত ডোজ জেনারেট করবে।
3. **ডাবল-ডোজমুক্ত নিরাপদ ব্র্যান্ড সুইচ:** `POST /schedules/:id/switch-brand` নতুন `stock_count` ও `confirmed: true` ছাড়া ব্লক করবে। এক Prisma ট্রানজ্যাকশনে পুরনো শিডিউল `stopped`, পুরনো অ্যালার্ট `resolved_at` (`schedule_id` বা `secondary_schedule_id` ধরে), পুরনো `scheduled_at > now` পেন্ডিং ডোজ `cancelled`, এবং নতুন শিডিউলের ডোজ **কেবল `> now` সময় থেকে** তৈরি হবে।
4. **`end_date` অটো-কমপ্লিশন:** ইন্টারঅ্যাকশন ও ডুপ্লিকেট কুয়েরিতে বাধ্যতামূলক `AND status = 'active' AND (end_date IS NULL OR end_date >= CURRENT_DATE)` থাকবে; ওয়ার্কার প্রতিদিন মেয়াদোত্তীর্ণ শিডিউল `completed` মার্ক করবে।
5. **অপ্টিমিস্টিক লকিং (`schedules.version`):** একসাথে একাধিক কেয়ারগিভার/রোগী একই শিডিউল এডিট করলে পুরনো `version` পাঠালে `409 Conflict` দেবে।
6. **ক্যানোনিকাল `composition_hash`:** `packages/db`-এর শেয়ার্ড হেল্পার `Decimal`-এর trailing zero সরাবে (`5.00 -> 5`), বেস ইউনিটে কনভার্ট করবে (`0.5g -> 500mg`, `0.05mg -> 50mcg`), এবং `generic_id` অক্ষরক্রমে সাজিয়ে হ্যাশ বানাবে (`tablet|ir|amlodipine:5mg+telmisartan:40mg`)।
7. **`is_nti` ক্লিনিক্যাল সেফটি ও মাসিক সাশ্রয় সূত্র:** `is_nti = true` (যেমন `Levothyroxine`) ওষুধ মোট সাশ্রয়ের যোগফল থেকে বাদ গিয়ে হলুদ সতর্কতা দেখাবে। স্টক ও মাসিক সাশ্রয় কেবল `piece`/`sachet` এককে হিসাব হবে (`ml`/`bottle`/`device` ট্র্যাক হবে না):
   $$\text{Weekly Units} = \text{dosage\_qty} \times \text{time\_slots.length} \times \text{active\_days\_per\_week}$$
   $$\text{Monthly Savings (৳)} = (\text{Current Unit Price} - \text{Alt Unit Price}) \times \left(\frac{\text{Weekly Units}}{7}\right) \times 30$$
8. **`PRN` আইসোলেশন:** `আজ+২ দিন` ডোজ জেনারেটর, `MISSED` চেকার, ৭ দিনের রিফিল লিস্ট ও Adherence % (`taken / total_scheduled * 100`, সপ্তাহ শুরু শনিবার, `cancelled`/`PRN`/ভবিষ্যৎ বাদ) কুয়েরিতে `schedule_type != 'prn'` বাধ্যতামূলক।
9. **২০-মিনিট ডাবল-ট্যাপ গার্ড:** একই শিডিউলে ২০ মিনিটের মধ্যে দ্বিতীয়বার `Taken` চাপলে `409` দেবে এবং UI-তে *"ভুল করে দুইবার চাপা রোধ"* নিশ্চিতকরণ (`confirm: true`) চাইবে।
10. **২-স্তরের স্মার্ট এস্কেলেশন (তাৎক্ষণিক `PRIMARY` `INFO`-সহ):** `L1 = scheduled_at + grace_minutes` (ডিফল্ট ৩০ মি., ডেমোতে ১ মি.)। অ্যাক্টিভ `ATTENDANT` থাকলে তাকে `MISSED_L1` এবং সাথে সাথে `PRIMARY`-কে `MISSED_INFO_PRIMARY` (`INFO`) যাবে; এরপর ৩০ মি. (ডেমোতে ১ মি.) পর লাল `MISSED_L2` যাবে `PRIMARY` ও `FAMILY_VIEWER`-এ। `ATTENDANT` না থাকলে সরাসরি `PRIMARY`/`FAMILY_VIEWER`-এ (কেয়ারগিভার না থাকলে রোগীকেই) `MISSED_L1` ও `MISSED_L2` যাবে।
11. **`OUTAGE_SUMMARY` (Render Free ডাউনটাইম সুরক্ষা):** ২ ঘণ্টার বেশি outage হলে পুরোনো পেন্ডিং ডোজ নীরবে `missed` হয়ে রোগীপ্রতি একটি `OUTAGE_SUMMARY` অ্যালার্ট যাবে।
12. **ইউনিফাইড `dedupe_key`:**
    * মিসড ডোজ: `{type}:{dose_log_id}:{recipient_id}`
    * ইন্টারঅ্যাকশন: `INTERACTION:{patient_id}:{rule_id}:{rule_version}:{min_schedule_id}:{max_schedule_id}:{recipient_id}`
    * ডুপ্লিকেট: `DUP:{patient_id}:{generic_id}:{schedule_id}:{recipient_id}`
    * অ্যালার্জি: `ALLERGY:{patient_id}:{generic_id}:{schedule_id}:{recipient_id}`
    * রিফিল: `REFILL:{schedule_id}:c{refill_cycle}:{recipient_id}` (`remaining_days = stock_count / daily_dosage_qty <= threshold` হলে ১ বার; `restock`-এ `refill_cycle++`)
    * ভাইটালস: `VITAL:{vital_log_id}:{recipient_id}`
13. **ইন্টারঅ্যাকশন ৬টি UI স্টেট (কখনো মিথ্যা "নিরাপদ" নয়):** (১) `যাচাইকৃত সতর্কতা` / `draft: ফার্মাসিস্ট-যাচাই বাকি`, (২) `ডুপ্লিকেট জেনেরিক / অ্যালার্জি সতর্কতা`, (৩) `কোনো পরিচিত সতর্কতা পাওয়া যায়নি` (ধূসর), (৪) `কাস্টম ওষুধ — স্বয়ংক্রিয় যাচাই হয়নি`, (৫) `যাচাই চলছে` (`pending`), (৬) `যাচাই ব্যর্থ — পুনরায় চেষ্টা করুন` (`failed`)।
14. **Vitals ডেঞ্জার থ্রেশহোল্ড:** BP-তে `systolic_bp >= 160` বা `diastolic_bp >= 100` বা `systolic_bp <= 90`, অথবা `blood_sugar_mmol < 3.9` বা `>= 14.0` হলে `is_abnormal = true` ও `VITAL_ALERT`।
15. **আন্তর্জাতিক E.164 ফোন ও রেট-লিমিট + ক্লিনআপ:** `^\+[1-9]\d{7,14}$` গৃহীত; `01XXXXXXXXX` লিখলে অটো `+880` যুক্ত হবে। ৫ বার ভুল লগইনে ১৫ মিনিট লকআউট (অ্যাডমিন আনলকসহ), ইনভাইট রিডিম ৫/১৫ মি.। ওয়ার্কার ঘণ্টায় একবার মেয়াদোত্তীর্ণ `rate_limits` ও `sse-token` পরিষ্কার করবে।
16. **অ্যাক্টিভ ব্র্যান্ড লক ও অ্যাডমিন সেলফ-লকআউট:** `schedules`-এ অ্যাক্টিভ ব্যবহার `> 0` হলে `PATCH /admin/brands/:id`-এ উপাদান/ফর্ম/রিলিজ বদলাতে চাইলে `409 BRAND_IN_USE`। অ্যাডমিন নিজেকে বা সর্বশেষ অ্যাক্টিভ অ্যাডমিনকে ডিঅ্যাক্টিভেট করলে `400`।
17. **মাল্টি-ট্যাব ও SSE-সিঙ্কড লোকাল অ্যালার্ম:** `localStorage`-এ `ringedDoseIds` ও `scheduledAt <= now <= scheduledAt + 5m` রেঞ্জ চেক; কেয়ারগিভার ডোজ আপডেট করলে SSE `dose_updated` ইভেন্টে রোগীর ক্যাশ রিফ্রেশ; লগআউটে ক্যাশ ক্লিয়ার।
