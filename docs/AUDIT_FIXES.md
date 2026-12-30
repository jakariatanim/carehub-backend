# Approved fixes (override docs/spec/* wherever they differ)
## Hosting
- Frontend: Zakaria's Render account. Backend: Sagor's Render account and Sagor's GitHub repo. No VPS/Vercel/Netlify.
- Pin exact versions. Use Prisma 6 (URL `connection_limit`): API 3, Worker 2, LISTEN 1+1 (entrypoint.sh sets it).
- Advisory locks: only `pg_try_advisory_xact_lock` inside a transaction.
- Render health check path `/api/v1/health?probe=live`; UptimeRobot uses `/api/v1/health`. Worker writes heartbeat at startup.
- sse-token is cleaned by the API process (not worker). On SSE error: close, get a NEW token, reconnect with backoff; polling 30s meanwhile.
- Docker base: Debian slim (bash). Prisma CLI in `dependencies`. Start from built JS only.
## Database / logic
- `days_of_week Int[] @default([])`; CHECK: empty OR interval_days IS NULL.
- CHECK and partial unique indexes: hand-written SQL in migrations. `prisma db push` is forbidden.
- Edit/reactivate: revive a `cancelled` future dose on the same slot (set pending + new time).
- Create/edit schedule: API generates doses immediately in the same transaction (shared generator in packages/db).
- "Today" = patient.timezone date, never `CURRENT_DATE`.
- L1 = scheduled_at + schedules.grace_minutes. L2 = L1 time + patient.missed_alert_after_minutes.
- Status changes are conditional atomic updates; stock changes in the same transaction.
- Refill daily dose = weekly units / 7 (interval_days: weekly units = qty * slots * 7/interval).
- PIN = temporary password; after reset/assisted-create: must_change_password = true. `/auth/me` stays allowed.
## Security / honesty
- Admin never receives result_json, patient fields in audit diff, or health data.
- Admin/PIN password reset: audit log + SECURITY_NOTICE to user and PRIMARY. (Known limit: without SMS an admin reset cannot be fully prevented.)
- Every by-id route resolves the owning patient from the DB row, then checks permission. Revoked link hides old alerts.
- Frontend sends a CSP header. Upload: check magic bytes + body limit. Set `trust proxy` = 1.
- Never invent verified prices: seed `last_verified_at = null`, UI says "ডেমো দাম, যাচাই হয়নি". All 27 rules stay `draft`.
## UI
- Button on #EA580C uses #111827 text. Muted and status colors only on white / #F8FAFC, status always with icon + word.
- Logo only on white or #F8FAFC. Input border #64748B. Focus ring #312E81.
## Team
- Shared helpers in Phase 0 also include resolveAlerts.
- Price disclaimer with last_verified_at = null shows "ডেমো দাম, যাচাই হয়নি" instead of a date.
- `/patient/summary-card` page + API = Zakaria. Prescription and vitals components = Zakaria; Sagor only imports them.
- Priority: P0 first, then P1, then P2.
- Tests split: #7a vitals (Z) #7b end_date excluded from interaction (S); #8a idempotency/refill (S) #8b outage (Z); #9 (S, needs Z3 merged).
