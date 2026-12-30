#!/usr/bin/env bash
# Render Free: API + Worker as two OS processes in one container.
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL missing}"
npx --no-install prisma migrate deploy --schema packages/db/prisma/schema.prisma
sep='?'; [[ "$DATABASE_URL" == *\?* ]] && sep='&'
base="$DATABASE_URL"
# Supabase session pooler allows 15 clients: API 3 + Worker 2 + 2 LISTEN = 7
DATABASE_URL="${base}${sep}connection_limit=3" node --max-old-space-size=200 backend/dist/index.js &
api=$!
DATABASE_URL="${base}${sep}connection_limit=2" node --max-old-space-size=160 worker/dist/index.js &
worker=$!
stop() { kill -TERM "$api" "$worker" 2>/dev/null || true; }
trap 'stop; wait || true; exit 0' TERM INT
code=0; wait -n || code=$?
stop; wait || true
# any unexpected exit must restart the container
exit $(( code == 0 ? 1 : code ))
