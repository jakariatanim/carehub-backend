---
trigger: always_on
---
# Security checklist (every phase)
- Auth: requireAuth checks JWT + is_active + token_version + must_change_password.
- RBAC/IDOR: by-id routes load owner from DB then check link + permission. Admin gets 403 on health data.
- Zod validation on every input; rate limit login/register/invite; Helmet; strict CORS.
- No dangerouslySetInnerHTML. No secrets in code or chat. No paid/third-party runtime API, CDN or web font.
- Images: <=300KB client, <=500KB server, magic bytes, `Cache-Control: private, no-store`.
- Health data never in logs, job errors, or admin responses.
- Tests run only on the local database.
