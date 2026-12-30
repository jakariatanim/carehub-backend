# API Contract (locked, 68 endpoints)
change = both members agree. Conflicts: docs/AUDIT_FIXES.md wins.

## Contract fixes
- `GET /health?probe=live` = process alive only (200). Plain `/health` = DB + heartbeat (503 if >5m).
- `POST /patients/assisted-create`: any CAREGIVER; creates an approved PRIMARY link.
- `PATCH /doses/:id/status` `undo` also works on `skipped`.
- Admin responses are field-whitelisted: no `result_json`, no patient health data.

## ৬. সম্পূর্ণ API এন্ডপয়েন্ট কন্ট্রাক্ট (মোট ৬৮টি এন্ডপয়েন্ট, `/api/v1/...`)

**অভিন্ন এরর ফরম্যাট:** `{ "success": false, "error": { "code": "...", "message_bn": "...", "message_en": "..." } }`

* **১. Health (১টি):**
  1. `GET /api/v1/health` (DB `SELECT 1` + Worker হার্টবিট বয়স; >৫ মিনিট হলে `503`)
* **২. Auth ও SSE (৭টি):**
  2. `POST /api/v1/auth/register`
  3. `POST /api/v1/auth/login`
  4. `POST /api/v1/auth/logout` (`token_version++`)
  5. `GET /api/v1/auth/me`
  6. `PATCH /api/v1/auth/change-password` (`token_version++`, `must_change_password = false`)
  7. `POST /api/v1/auth/sse-token` (৩০ সেকেন্ড ওয়ান-টাইম ইন-মেমোরি টোকেন)
  8. `GET /api/v1/events` (`?token=...` — SSE স্ট্রিম, `: ping` প্রতি ২৫ সেকেন্ডে)
* **৩. Settings, Care Circle ও Allergies (১২টি):**
  9. `GET /api/v1/settings`
  10. `PATCH /api/v1/settings`
  11. `POST /api/v1/patients/assisted-create`
  12. `PATCH /api/v1/patients/:id/reset-pin` (`token_version++` + `SECURITY_NOTICE`)
  13. `POST /api/v1/invites/generate`
  14. `POST /api/v1/invites/redeem` (রেট-লিমিটেড: ৫/১৫ মি.)
  15. `GET /api/v1/links`
  16. `PATCH /api/v1/links/:id` (approve / reject / permission)
  17. `DELETE /api/v1/links/:id` (revoke)
  18. `GET /api/v1/patients/:id/allergies`
  19. `POST /api/v1/patients/:id/allergies`
  20. `DELETE /api/v1/patients/:id/allergies/:allergyId`
* **৪. Medicines, Savings ও Refill List (৪টি):**
  21. `GET /api/v1/medicines/search` (`?q=`)
  22. `GET /api/v1/medicines/:brandId/alternatives` (`?weeklyUnits=`)
  23. `GET /api/v1/patients/:id/savings-summary`
  24. `GET /api/v1/patients/:id/refill-list` (`?days=7`)
* **৫. Prescriptions ও Schedules (১০টি):**
  25. `POST /api/v1/prescriptions`
  26. `GET /api/v1/prescriptions` (`?patientId=`)
  27. `PATCH /api/v1/prescriptions/:id`
  28. `POST /api/v1/prescriptions/:id/image` (`<= 500KB` সার্ভার লিমিট)
  29. `GET /api/v1/prescriptions/:id/image` (`Cache-Control: private, no-store`)
  30. `GET /api/v1/patients/:id/schedules`
  31. `POST /api/v1/schedules`
  32. `PATCH /api/v1/schedules/:id` (`version` অপ্টিমিস্টিক লকিংসহ)
  33. `POST /api/v1/schedules/:id/switch-brand` (`new_brand_id`, `stock_count`, `confirmed: true`)
  34. `PATCH /api/v1/schedules/:id/restock` (`refill_cycle++`, `refill_alerted_at = null`)
* **৬. Doses, Vitals, Jobs, Alerts ও Summary Card (১২টি):**
  35. `GET /api/v1/patients/:id/doses/today`
  36. `PATCH /api/v1/doses/:id/status` (`taken`/`taken_late`/`skipped`/`undo`, `confirm` ২০-মি. গার্ডসহ)
  37. `POST /api/v1/doses/prn` (প্রয়োজনভিত্তিক ডোজ রেকর্ড)
  38. `GET /api/v1/patients/:id/doses/history` (`?range=7d|30d`)
  39. `POST /api/v1/patients/:id/vitals`
  40. `GET /api/v1/patients/:id/vitals` (`?days=14|30`)
  41. `GET /api/v1/interaction-jobs/:id`
  42. `GET /api/v1/alerts` (`?unreadOnly=`)
  43. `PATCH /api/v1/alerts/read-all`
  44. `PATCH /api/v1/alerts/:id/acknowledge`
  45. `PATCH /api/v1/alerts/:id/resolve`
  46. `GET /api/v1/patients/:id/summary-card` (`?days=30` — Adherence %, `skip_reason` অ্যাগ্রিগেশন ও ১৪ দিনের Vitals ট্রেন্ড)
* **৭. Admin Ops — প্রাইভেসি-সেফ (২২টি):**
  47. `GET /api/v1/admin/overview`
  48. `GET /api/v1/admin/data-quality`
  49. `GET /api/v1/admin/generics`
  50. `POST /api/v1/admin/generics`
  51. `PATCH /api/v1/admin/generics/:id`
  52. `GET /api/v1/admin/brands`
  53. `POST /api/v1/admin/brands`
  54. `PATCH /api/v1/admin/brands/:id` (`409 BRAND_IN_USE` লকসহ)
  55. `POST /api/v1/admin/brands/preview-hash`
  56. `GET /api/v1/admin/interactions`
  57. `POST /api/v1/admin/interactions`
  58. `PATCH /api/v1/admin/interactions/:id`
  59. `DELETE /api/v1/admin/interactions/:id`
  60. `POST /api/v1/admin/interactions/simulate`
  61. `GET /api/v1/admin/users`
  62. `PATCH /api/v1/admin/users/:id/status` (সেলফ ও সর্বশেষ অ্যাডমিন সুরক্ষা `400`)
  63. `PATCH /api/v1/admin/users/:id/unlock`
  64. `POST /api/v1/admin/users/:id/reset-password` (`must_change_password = true`, `token_version++`)
  65. `GET /api/v1/admin/jobs` (`?status=`)
  66. `POST /api/v1/admin/jobs/:id/retry`
  67. `POST /api/v1/admin/jobs/retry-failed`
  68. `GET /api/v1/admin/audit-logs`

### ঘ. Endpoint × Role অ্যাক্সেস ম্যাট্রিক্স

| এন্ডপয়েন্ট গ্রুপ | Patient | Caregiver (`PRIMARY`) | Caregiver (`ATTENDANT`) | Caregiver (`FAMILY_VIEWER`) | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/v1/health` | পাবলিক | পাবলিক | পাবলিক | পাবলিক | পাবলিক |
| `/auth/*`, `/settings`, `/events` | নিজের | নিজের | নিজের | নিজের | নিজের |
| `POST /patients/assisted-create`, `PATCH /reset-pin` | না (`403`) | হ্যাঁ | না (`403`) | না (`403`) | না (`403`) |
| `POST /invites/generate`, `PATCH /links/:id` | নিজের | না (`403`) | না (`403`) | না (`403`) | না (`403`) |
| `POST /invites/redeem` | না (`403`) | হ্যাঁ | হ্যাঁ | হ্যাঁ | না (`403`) |
| `DELETE /links/:id` (revoke) | নিজের | নিজের | নিজের | নিজের | না (`403`) |
| `GET /medicines/search`, `/alternatives` | হ্যাঁ | হ্যাঁ | হ্যাঁ | হ্যাঁ | হ্যাঁ |
| `/prescriptions/*`, `/schedules/*`, `/allergies/*` (Write) | নিজের | লিংকড রোগীর | না (`403`) | না (`403`) | **না (`403`)** |
| `/prescriptions/*`, `/schedules/*`, `/savings`, `/refill-list` (Read) | নিজের | লিংকড রোগীর | লিংকড রোগীর | লিংকড রোগীর | **না (`403`)** |
| `/doses/*` ও `/vitals` (Write) | নিজের | লিংকড রোগীর | লিংকড রোগীর | না (`403`) | **না (`403`)** |
| `/doses/*`, `/vitals`, `/summary-card`, `/interaction-jobs/:id` (Read) | নিজের | লিংকড রোগীর | লিংকড রোগীর | লিংকড রোগীর | **না (`403`)** |
| `/alerts/*` (Read / Ack / Resolve) | নিজের | নিজের | নিজের | নিজের | নিজের |
| `/admin/*` (স্বাস্থ্যতথ্য ছাড়া সব অপস) | না (`403`) | না (`403`) | না (`403`) | না (`403`) | হ্যাঁ |
