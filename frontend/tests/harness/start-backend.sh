#!/bin/sh
# Starts a THROW-AWAY backend for the browser E2E suite: copy of ../backend, fresh SQLite database, seeded reference data, one admin account,
# relaxed rate limits, console email log, and a fake eSewa/Khalti gateway. Never touches your real database. Runs in the foreground (Ctrl-C to stop).
#
#   cd frontend && sh tests/harness/start-backend.sh          # terminal 1
#   npm run dev                                                 # terminal 2   (Vite on http://localhost:5173 proxies /api)
#   ADMIN_EMAIL=admin@e2e.test ADMIN_PASSWORD=Adm1n-Strong-Pass!7 SERVER_LOG=/tmp/mp-e2e/server.log BASE_URL=http://localhost:5173 npm run test:e2e   # terminal 3
#
# Needs Python with the backend requirements installed (activate your venv first). Override with: BACKEND_DIR, WORK, PORT, PUBLIC_ORIGIN.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
BACKEND_DIR=${BACKEND_DIR:-$HERE/../../../backend}
WORK=${WORK:-/tmp/mp-e2e}
PORT=${PORT:-8000}
PUBLIC_ORIGIN=${PUBLIC_ORIGIN:-http://localhost:5173}
rm -rf "$WORK"; mkdir -p "$WORK"
cp -r "$BACKEND_DIR" "$WORK/backend"
cd "$WORK/backend"
rm -f db.sqlite3 .env; rm -rf media private_media
: > "$WORK/paid.txt"

export DEBUG=True DB_NAME= ALLOWED_HOSTS=localhost,127.0.0.1 PORT="$PORT" PYTHONDONTWRITEBYTECODE=1
export SECRET_KEY="e2e-$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
export THROTTLE_ANON=100000/hour THROTTLE_USER=100000/hour THROTTLE_AUTH=100000/minute THROTTLE_CHATBOT=100000/minute THROTTLE_WEBHOOK=100000/minute THROTTLE_DOWNLOAD=100000/minute
export PAYMENT_PROVIDERS=sandbox,esewa,khalti KHALTI_SECRET_KEY=e2e-khalti-secret PAYMENT_WEBHOOK_SECRET="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
export BACKEND_PUBLIC_URL="$PUBLIC_ORIGIN" FRONTEND_URL="$PUBLIC_ORIGIN" GATEWAY_PAID_FILE="$WORK/paid.txt"

python3 manage.py migrate -v0
python3 manage.py seed_initial_data > /dev/null
ADMIN_EMAIL=admin@e2e.test ADMIN_PASSWORD='Adm1n-Strong-Pass!7' python3 manage.py ensure_admin > /dev/null
echo "Scratch backend on http://127.0.0.1:$PORT   log (emails!) -> $WORK/server.log   paid-file -> $WORK/paid.txt"
exec python3 "$HERE/e2e_server.py" > "$WORK/server.log" 2>&1
