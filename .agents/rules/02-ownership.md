---
trigger: always_on
---
# Ownership (enforced by hook: carehub-backend/scripts/ownership.json)
- Edit only your own paths. Never edit partner's files, even to fix a bug: write the message the user should send the partner.
- Everything not listed is SHARED and locked (schema, API_CONTRACT, app.ts, worker index, layout, theme, ui kit, package.json).
  Changing one: ask in Bangla, user confirms partner agreed, make a small separate save with `--shared`.
- Only zakaria/phase-0 may edit everything.
- Use shared helpers instead of reaching into partner code: createAlert, publishEvent, enqueueInteractionCheck, generateDoses.
