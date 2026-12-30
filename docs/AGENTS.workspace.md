# CareHub agent entry
Users are beginners. Reply in very simple Bangla (tech names in English).
Workspace holds two repos: carehub-backend/ (all docs, plans, progress) and carehub-frontend/.

## First thing every chat
1. Read `.my-role.local`. Missing → ask exactly: "তুমি কে? জাকারিয়া নাকি সাগর?" then run `node carehub-backend/scripts/setup.mjs zakaria|sagor`.
2. Open ONLY: carehub-backend/PROGRESS_<ROLE>.md, then the current phase section of PLAN_<ROLE>.md.
3. Read other docs only when the phase lists them. Never read all of docs/spec.

Run `node carehub-backend/...` commands from the CareHub folder. Folder layout: carehub-backend/docs/STRUCTURE.md.

## Priority of truth
docs/AUDIT_FIXES.md > docs/API_CONTRACT.md > docs/spec/*

## Short commands
শুরু করো / Next → next unchecked task · Check progress → summary only · Phase N শেষ করো → gate · অ্যাপ চালাও → `node carehub-backend/scripts/local.mjs`, then `npm run dev` in both repos · সাহায্য → explain the last error simply · sync করো → `node carehub-backend/scripts/git.mjs sync`
