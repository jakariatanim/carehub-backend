# CareHub UI Polish Guide (জাকারিয়া ও সাগরের জন্য)

> **লক্ষ্য:** সব backend ও API লজিক অপরিবর্তিত রেখে `carehub-frontend`-এর সব পেজকে একরকম প্রিমিয়াম, শান্ত, পরিষ্কার ও চোখের আরামদায়ক **Calm Mist + Emerald + Deep Indigo** ডিজাইন সিস্টেমে নিয়ে আসা।
> **কঠোর নিয়ম:** কোনো backend ফাইল, API রুট, ডাটাবেস স্কিমা বা auth লজিকে হাত দেওয়া যাবে না।

---

## ১) কাজের ভাগ (Zero Merge Conflict)

| কে | কোন পেজগুলোর UI রিডিজাইন করবে | মূল ফাইলসমূহ (`carehub-frontend/`) |
|---|---|---|
| **জাকারিয়া (Zakaria)** | Public: `/`, `/login`, `/register` | `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/register/page.tsx` |
| **জাকারিয়া (Zakaria)** | **Patient Dashboard (৪টি পেজ):** `/patient/today`, `/patient/prescriptions`, `/patient/history`, `/patient/summary-card` | `src/app/patient/*/page.tsx`, `src/components/vitals/vitals-panel.tsx` |
| **সাগর (Sagor)** | **Caregiver Dashboard (২টি পেজ):** `/caregiver/dashboard`, `/caregiver/patients/[id]` | `src/components/caregiver/caregiver-dashboard.tsx`, `src/components/caregiver/patient-detail.tsx` |
| **সাগর (Sagor)** | **Admin Dashboard (২টি পেজ):** `/admin`, `/admin/catalog` | `src/components/admin/admin-ops.tsx`, `src/components/admin/catalog-manager.tsx` |
| **সাগর (Sagor)** | **Shared Feature Pages (২টি পেজ):** `/medicines`, `/notifications` | `src/components/medicines/medicines-explorer.tsx`, `src/components/alerts/notifications-center.tsx` |
| **শেষে দুজনে / জাকারিয়া** | `/settings` | `src/app/settings/page.tsx` |

> **শেয়ার্ড UI ফাউন্ডেশন (ইতিমধ্যেই আপডেট করা — সাগর শুধু ব্যবহার করবে, অনুমতি ছাড়া বদলাবে না):**
> `src/styles/theme.css`, `src/app/globals.css`, `src/components/ui/app-shell.tsx`, `src/components/ui/button.tsx`, `src/components/ui/disclaimer.tsx`, `src/components/ui/scroll-reveal.tsx`, `src/lib/app-context.tsx`, `public/fonts/*`, `public/carehub-logo.png`, `public/hero-care.jpg`, `public/images/*`।

---

## ২) ডিজাইন সিস্টেম ও UI নিয়ম (সব পেজে একই মান বজায় রাখবে)

### ক) রঙ ও ব্যাকগ্রাউন্ড (`src/styles/theme.css` — Raw hex লিখবে না!)
- **চোখের আরামদায়ক নরম ব্যাকগ্রাউন্ড (ঝকঝকে সাদা নয়):**
  - `--canvas: #D8E2E7` (মূল পেজ ব্যাকগ্রাউন্ড — Calm Mist)
  - `--navbar: #E2EAF0` (নেভবার, ফুটার ও সেকেন্ডারি সারফেস)
  - `--card: #EDF2F5` (কার্ড ও বক্স সারফেস)
- **ব্র্যান্ড রঙ:**
  - `--primary: #2E2A72` (Deep Indigo)
  - `--secondary: #4338CA`
  - `--accent: #046C4E` (Calm Emerald), `--on-accent: #FFFFFF`
- **স্পষ্ট লেখা (কোনো কম অপাসিটি বা ফ্যাকাশে কালো নয়!):**
  - `--ink: #0B1220` (শিরোনাম ও মূল লেখা)
  - `--muted: #1E293B` (সাবটাইটেল ও সহায়ক লেখা)
- **স্পষ্ট বর্ডার (সব সারফেসে WCAG >= 3:1):**
  - `--border: #64748B`
  - `--border-strong: #475569`
  - `--input-border: #334155`
- **বক্স ও কার্ডে রঙ-ভিন্নতার জন্য ৫টি Soft Tint Token:**
  - `--tint-emerald` / `--tint-emerald-border`
  - `--tint-indigo` / `--tint-indigo-border`
  - `--tint-amber` / `--tint-amber-border`
  - `--tint-teal` / `--tint-teal-border`
  - `--tint-rose` / `--tint-rose-border`
- **স্ট্যাটাস সবসময় রঙ + আইকন + শব্দ একসাথে:** `--safe`, `--warn`, `--danger`।

### খ) ফন্ট ও অ্যাক্সেসিবিলিটি (`src/app/globals.css`)
- **বাংলা ফন্ট:** **`Bornomala`** (`public/fonts/Bornomala-Regular.woff2`, `Bornomala-Bold.woff2`) — `unicode-range` দিয়ে বাংলা অক্ষর, `০-৯`, `৳` ও `।`-এ সেট করা।
- **ইংরেজি ফন্ট:** **`Inter`** (`@fontsource/inter`) — English UI ও `BP`/`PRN`/`PIN`/`Vitals`-এর মতো মিশ্র ইংরেজি শব্দে।
- **`Hind Siliguri` পুরোপুরি নিষিদ্ধ ও আনইনস্টল করা** — কখনোই পুনরায় যোগ করবে না।
- **ফন্ট সাইজ কন্ট্রোল:** হেডারে `[ − | ALargeSmall | + ]` (`17px → 19px → 21px`)। মাঝখানে `অ` থাকবে না। হাই-কনট্রাস্ট বাটনও থাকবে না (ডিফল্ট স্পষ্ট কনট্রাস্ট সবসময় চালু)।

### গ) নেভবার, মোশন ও হোভার
- লোগো `/carehub-logo.png?v=2` — **বক্স/বর্ডার/সাদা ব্যাকগ্রাউন্ড ছাড়া**, `h-7 sm:h-8`।
- অ্যাক্টিভ নেভ লিংকে **চারকোনা বর্ডার নয়** — `.ch-nav-link` Emerald আন্ডারলাইন হোভার।
- পেজের প্রতিটি বাটন, লিংক, ট্যাব ও কার্ডে মসৃণ **হোভার ইফেক্ট** (`transition-all duration-200`, হালকা lift `hover:-translate-y-0.5`, বর্ডার রঙ পরিবর্তন, arrow nudge `group-hover:translate-x-1`)।
- স্ক্রল অ্যানিমেশনের জন্য **`<ScrollReveal />`** (`src/components/ui/scroll-reveal.tsx`) ব্যবহার করবে (`prefers-reduced-motion` সাপোর্ট বিল্ট-ইন)।

### ঘ) ছবি, ডিসক্লেইমার ও সততা
- **কোনো এক্সটার্নাল CDN/গুগল ফন্ট/পেইড API নয়** (`next.config.ts` CSP-তে ব্লক হবে)। সব ছবি `carehub-frontend/public/`-এ লোকালি থাকবে (`<=300KB` অপ্টিমাইজড)।
- **বাধ্যতামূলক ডিসক্লেইমার (`<Disclaimer />`):**
  - দামের নিচে: `variant="price"` (`ডেমো দাম, যাচাই হয়নি। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।`)
  - ইন্টারঅ্যাকশন/অ্যালার্জি/Vitals কার্ডে: `variant="card"`
  - ফুটার/সেটিংস/প্রিন্টে: `variant="footer"`
- **সততা:** ভুয়া পরিসংখ্যান, ভুয়া রিভিউ, “অফলাইন বাংলা ভয়েস” (`public/sounds/` খালি), বা DGDA/Trade License দাবি করবে না। **অ্যাডমিন কখনোই রোগীর স্বাস্থ্যতথ্য দেখবেন না (403)।**

### ঙ) ভেরিফিকেশন ক্রম
- Desktop (`>=1280px`) → Mobile (`375–430px`) → Tablet (`768–1024px`) — কোনো horizontal scroll থাকা যাবে না।
- `বাংলা` ও `English` দুই ভাষায় এবং `17px / 19px / 21px` তিন ফন্ট সাইজেই চেক করবে।
- কাজ শেষে `npm --prefix carehub-frontend run typecheck`, `lint`, `test` ও `build` (dev server বন্ধ করে) চালাবে।

---

## ৩) সাগরের পেজগুলোর UI রিডিজাইন প্ল্যান (রেফারেন্সসহ)

1. **`/caregiver/dashboard` (`caregiver-dashboard.tsx`)**
   - *রেফারেন্স:* `EveryDose` (Family Hub) + `Hero Health` (মানসিক শান্তি ও রিফিল সতর্কতা)
   - *কী সুন্দর করবে:* উপরের সারাংশ/KPI বক্সগুলোতে **আলাদা soft tint রঙ** (`emerald`, `indigo`, `amber`, `teal`) ও স্পষ্ট বর্ডার; রোগীর কার্ডগুলো আলাদা পরিষ্কার গ্রিডে (অ্যাডহেয়ারেন্স স্ট্যাটাস: রঙ+আইকন+শব্দ); `Assisted-Create` ও ইনভাইট ফর্মকে পরিষ্কার শান্ত মোডাল/কার্ডে; ৭ দিনের রিফিল ও মাসিক সাশ্রয়ের তালিকা `ডেমো দাম` ডিসক্লেইমারসহ; `ScrollReveal` ও হোভার।
2. **`/caregiver/patients/[id]` (`patient-detail.tsx`)**
   - *রেফারেন্স:* `Medisafe` (রোগীর আজকের ডোজ ও সতর্কতা) + `MyTherapy` (হিস্ট্রি/Vitals)
   - *কী সুন্দর করবে:* স্পষ্ট ট্যাব বার (বক্স বর্ডার ছাড়া, অ্যাক্টিভ আন্ডারলাইন/পিল); সকাল/দুপুর/বিকেল-সন্ধ্যা/রাত/PRN ডোজ বক্সে আলাদা tint রঙ; ইন্টারঅ্যাকশন/অ্যালার্জি সতর্কতা কার্ডে `tint-rose`/`tint-amber` + `<Disclaimer variant="card" />`; দ্বিগুণ টাইমজোন পরিষ্কার ব্যাজ।
3. **`/medicines` (`medicines-explorer.tsx`)**
   - *রেফারেন্স:* `MedEx` (ব্র্যান্ড+মাত্রা+জেনেরিক+কোম্পানি+ফর্ম আইকন) + `Arogga`/`MedEasy` (`৳` দাম ও সাশ্রয় ব্যাজ) + `Drugs.com` (ডিস্ট্রাকশন-ফ্রি সার্চ)
   - *কী সুন্দর করবে:* সার্চ-ফার্স্ট বড় হেডার ব্যান্ড (`যেমন: Napa` প্লেসহোল্ডার), কার্ডে ডোজ ফর্ম আইকন + জেনেরিক + কোম্পানি + `NTI` সতর্কতা ব্যাজ + সাশ্রয়ী বিকল্প তুলনা (`tint-emerald` হাইলাইট) + `<Disclaimer variant="price" lastVerifiedAt={...} />`। *কোনো কার্ট/ডেলিভারি/অফার থাকবে না।*
4. **`/notifications` (`notifications-center.tsx`)**
   - *রেফারেন্স:* `Drugs.com` (Severity key) + পরিষ্কার ইনবক্স লেআউট
   - *কী সুন্দর করবে:* L1/L2 মিসড-ডোজ, রিফিল ও ইন্টারঅ্যাকশন অ্যালার্ট আলাদা রঙের লেফট-বার ও tint ব্যাজে (`tint-rose`, `tint-amber`, `tint-teal`); filter ট্যাব ও Mark-as-read বাটনে মসৃণ হোভার।
5. **`/admin` (`admin-ops.tsx`) ও `/admin/catalog` (`catalog-manager.tsx`)**
   - *রেফারেন্স:* পরিষ্কার অপস ড্যাশবোর্ড (হেলথ ডেটা সম্পূর্ণ আড়ালে!)
   - *কী সুন্দর করবে:* প্রাইভেসি-সেফ KPI কার্ডগুলোতে আলাদা tint রঙ ও স্পষ্ট বর্ডার; ডেটা কোয়ালিটি, জব কিউ, ইন্টারঅ্যাকশন সিমুলেটর (`Drugs.com` ধাঁচের add/check ও লাল/হলুদ ফলাফল) ও অডিট লগ পরিষ্কার টেবিল/কার্ডে; ক্যাটালগ ম্যানেজারে সার্চ, ফিল্টার ও ড্রাফট/রিভিউ ব্যাজ স্পষ্ট।

---

## ৪) Git Workflow (সিঙ্ক → কাজ → সেভ)

1. প্রথমে দুজনেই নিশ্চিত করো যে জাকারিয়ার UI foundation PR (`main`-এ মার্জ হওয়ার পর) সিঙ্ক হয়েছে:
   ```bash
   node carehub-backend/scripts/git.mjs sync
   ```
2. সাগর নিজের ব্রাঞ্চ খুলবে (কোনো backend বদল নয়):
   - যদি `git.mjs start` ব্যবহার করো (অথবা `git.mjs` guard অনুযায়ী `sagor/phase-<N>` ব্রাঞ্চ লাগে, যেমন `sagor/phase-7`)।
3. নিজের পেজগুলোতে কাজ শেষ হলে `typecheck`, `lint`, `test` এবং `next build` (dev server বন্ধ রেখে) পাস করিয়ে সেভ ও PR ওপেন করো:
   ```bash
   node carehub-backend/scripts/git.mjs save "ui polish: caregiver, admin, medicines, notifications"
   ```
   *(নোট: শেয়ার্ড ফাইল বদলাতে হলে আগে জাকারিয়াকে জানাবে এবং `--shared` দিয়ে আলাদা ছোট save করবে।)*
