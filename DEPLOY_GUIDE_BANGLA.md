# Live deploy (Phase 0 merge হওয়ার পর)
Render-এর বোতামের নাম একটু আলাদা দেখালে Antigravity-কে লেখাটা জানাও।

## ১. Supabase (সাগর)
Project → **Connect** → **Session pooler** → URI copy করো। Port `5432` হতে হবে (`6543` নয়)। `[YOUR-PASSWORD]`-এর জায়গায় password বসাও। Password-এ `@ # ? /` থাকলে Antigravity-কে জিজ্ঞেস না করে শুধু অক্ষর-সংখ্যার নতুন password সেট করো।

## ২. Render Backend (সাগরের account)
New → **Web Service** → GitHub থেকে `carehub-backend` → Language/Runtime: **Docker** → Branch `main` → Region Singapore → Instance **Free**।
- Health Check Path: `/api/v1/health?probe=live`
- Environment variables: `DATABASE_URL` (ধাপ ১), `JWT_SECRET` ও `INVITE_HMAC_SECRET` (Render-এর **Generate** বোতাম), `JWT_TTL=7d`, `APP_ENV=production`, `FRONTEND_ORIGIN` (পরে ধাপ ৪ থেকে), `PORT=4000`, `FIRST_ADMIN_PHONE`, `FIRST_ADMIN_PASSWORD`।

## ৩. Production seed (সাগর, নিজে, একবার)
Backend deploy সফল হওয়ার পর। `CareHub` folder-এ Terminal খুলে:
```
node carehub-backend/scripts/seed-live.mjs
```
Supabase URL, admin ফোন ও password চাইবে। লেখা দেখা যাবে না, paste করে Enter দাও। **এই তথ্য AI chat-এ দেবে না।** `seed_dev` live-এ চালাবে না।
(আগে ওই PC-তে `local.mjs` চালানো থাকতে হবে।)

## ৪. Render Frontend (জাকারিয়ার account)
New → Web Service → `carehub-frontend` → Runtime **Node** → Region Singapore → Free।
- Build: `npm ci --include=dev && npm run build`
- Start: `npm start`
- Env: `NEXT_PUBLIC_API_URL` = backend-এর URL (শেষে `/` ছাড়া), `NEXT_PUBLIC_APP_NAME=CareHub`

তারপর Frontend URL সাগরকে দাও। সাগর `FRONTEND_ORIGIN`-এ বসিয়ে save করবে (শেষে `/` ছাড়া)।

## ৫. UptimeRobot (সাগর)
দুটি HTTP monitor, ৫ মিনিট পরপর: Frontend URL, এবং `BACKEND-URL/api/v1/health`।

## ৬. যাচাই
- `BACKEND-URL/api/v1/health` খুললে ok দেখাবে।
- Frontend-এ register ও login করো।

## সমস্যা হলে
| দেখছো | সম্ভাব্য কারণ |
|---|---|
| `503` | Worker চলছে না বা heartbeat পুরনো; Render Logs দেখো |
| `max clients reached` | connection limit; local থেকে live DB-তে যুক্ত থাকলে বন্ধ করো |
| CORS error | `FRONTEND_ORIGIN` হুবহু মিলছে না |
| প্রথমবার ~১ মিনিট দেরি | Free service ঘুম থেকে উঠছে |
| DB connect হয় না | Supabase project pause হয়েছে কি না দেখো |

ডেমোর ১০ মিনিট আগে দুটো URL একবার খুলে রাখো।
