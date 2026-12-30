---
trigger: always_on
---
# Workflow
- Before editing anything, be on your phase branch (`git.mjs status`); run `start <N>` only if not already on it.
- Live deploy tasks need main: save → user merges PR → `start <N>` again → deploy → tick → save.
- One phase at a time. Never start phase N+1 while N has an unchecked box.
- Phase start: `node carehub-backend/scripts/git.mjs start <N>`. Save: `... git.mjs save "msg"`. Never run raw git commit/push, `--no-verify`, or touch main.
- After each task: tick its box in your PROGRESS file (only after it really works).
- After each feature: add 3–4 simple Bangla lines to docs/defense/<role>.md.
- A box may become `[~]` (deferred) only for P2 or partner-blocked work, only after the user says yes. Never for tests of P0 or security.
- Same error fails twice → stop, explain in Bangla, ask. Do not loop (quota).
- Never ask the user to paste passwords, tokens or the live database URL into chat.
- Phase gate, in order: (1) `node carehub-backend/scripts/gate.mjs` (2) security checklist (rule 03) (3) UI checklist (rule 04) (4) update PROGRESS (5) check docs/defense/<role>.md is complete (6) save → give PR steps.
- Never claim a check passed unless you ran it. Unverifiable = say so and leave unticked.
- PR steps to tell the user: open printed link → Create pull request → Merge pull request → Confirm → tell partner "sync করো".
- Blocked by partner's unmerged work: say so in Bangla, do another task in the same phase.
- Save quota: no long explanations, no rereading, no rewriting working files.
