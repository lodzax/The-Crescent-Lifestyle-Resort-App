#!/usr/bin/env bash
# Regenerates the staff training guide's screenshots on a throwaway copy of the app: its own MariaDB and
# app server on private ports, made-up sample data, and a headless browser that plays through a working day.
# Nothing touches an installed Crescent server or its database. See README.md in this folder.
#
# Usage: docs/training/capture/capture.sh [output folder]   (default: docs/training/images)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$(cd "$HERE/../../.." && pwd)"
OUT="${1:-$APP/docs/training/images}"
DB_PORT="${CAPTURE_DB_PORT:-3399}"
APP_PORT="${CAPTURE_APP_PORT:-8099}"

die() { echo "capture: $*" >&2; exit 1; }
random() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

for tool in node mariadb-install-db mariadbd mariadb mariadb-admin setsid curl; do
  command -v "$tool" >/dev/null || die "$tool is not installed (see README.md)"
done
[ -d "$HERE/node_modules/playwright-core" ] || die "run 'npm install' in $HERE first"
[ -x "$APP/node_modules/.bin/tsx" ] && [ -x "$APP/node_modules/.bin/vite" ] || die "run 'npm ci' in $APP first"
for port in "$DB_PORT" "$APP_PORT"; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    die "port $port is already in use: set CAPTURE_DB_PORT or CAPTURE_APP_PORT"
  fi
done

WORK="$(mktemp -d -t crescent-capture.XXXXXX)"
DB_PID=""
APP_PID=""
cleanup() {
  if [ -n "$APP_PID" ]; then kill -TERM -- "-$APP_PID" 2>/dev/null || true; fi
  if [ -n "$DB_PID" ]; then
    mariadb-admin --no-defaults -S "$WORK/db.sock" -u root shutdown 2>/dev/null || kill "$DB_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT  # WORK is private (mode 700), so the passwords written into it stay private

echo "Starting a throwaway database on port $DB_PORT"
mariadb-install-db --no-defaults --datadir="$WORK/db" --auth-root-authentication-method=normal --skip-test-db \
  >"$WORK/db-install.log" 2>&1 || { cat "$WORK/db-install.log"; die "mariadb-install-db failed"; }
mariadbd --no-defaults --datadir="$WORK/db" --socket="$WORK/db.sock" --port="$DB_PORT" --bind-address=127.0.0.1 \
  --pid-file="$WORK/db.pid" --log-error="$WORK/db.err" --skip-name-resolve &
DB_PID=$!
sql() { mariadb --no-defaults -S "$WORK/db.sock" -u root -e "$1"; }
for _ in $(seq 60); do sql 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
sql 'SELECT 1' >/dev/null 2>&1 || { cat "$WORK/db.err"; die "the database did not start"; }
DB_PW="$(random 12)"
sql "CREATE DATABASE crescent CHARACTER SET utf8mb4;
     CREATE USER 'crescent'@'127.0.0.1' IDENTIFIED BY '$DB_PW';
     GRANT ALL PRIVILEGES ON crescent.* TO 'crescent'@'127.0.0.1';"

echo "Building the app"
(cd "$APP" && node_modules/.bin/vite build --outDir "$WORK/dist" --emptyOutDir --logLevel warn)

cat >"$WORK/config.json" <<EOF
{ "port": $APP_PORT, "staticDir": "$WORK/dist",
  "db": { "host": "127.0.0.1", "port": $DB_PORT, "user": "crescent", "password": "$DB_PW", "database": "crescent" } }
EOF
ADMIN_EMAIL="trainer@crescent.example"
ADMIN_PW="Train-$(random 6)"
printf 'ADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' "$ADMIN_EMAIL" "$ADMIN_PW" >"$WORK/creds.env"
(cd "$APP" && CRESCENT_ADMIN_NAME="Training Admin" CRESCENT_ADMIN_EMAIL="$ADMIN_EMAIL" CRESCENT_ADMIN_PASSWORD="$ADMIN_PW" \
  node_modules/.bin/tsx server/main.ts admin "$WORK/config.json")

echo "Starting a throwaway app server on port $APP_PORT"
# setsid puts the server in its own process group, so cleanup stops tsx and the node process it starts
(cd "$APP" && exec setsid node_modules/.bin/tsx server/main.ts serve "$WORK/config.json") >"$WORK/server.log" 2>&1 &
APP_PID=$!
for _ in $(seq 60); do curl -fsS -o /dev/null "http://127.0.0.1:$APP_PORT/" 2>/dev/null && break; sleep 0.5; done
curl -fsS -o /dev/null "http://127.0.0.1:$APP_PORT/" 2>/dev/null || { cat "$WORK/server.log"; die "the app server did not start"; }

export CAPTURE_BASE="http://127.0.0.1:$APP_PORT" CAPTURE_CREDS="$WORK/creds.env" CAPTURE_SHOTS="$WORK/shots"
# CAPTURE_ONLY="01 02 03 04 17" runs just those steps (the steps depend on each other, so include what a step needs)
for step in "$HERE"/[0-9][0-9]-*.cjs; do
  if [ -n "${CAPTURE_ONLY:-}" ] && [[ " $CAPTURE_ONLY " != *" $(basename "$step" | cut -c1-2) "* ]]; then continue; fi
  echo "== $(basename "$step")"
  node "$step"
done

mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
if python3 -c 'import PIL' 2>/dev/null; then
  python3 "$HERE/optimize-images.py" "$WORK/shots" "$OUT"
else
  echo "Pillow is not installed: copying the screenshots uncompressed"
  cp "$WORK/shots"/*.png "$OUT/"
fi
for old in "$OUT"/*.png; do
  [ -e "$old" ] || continue
  [ -e "$WORK/shots/$(basename "$old")" ] || echo "Not made by this run (delete it if the guide no longer uses it): $old"
done
echo "Screenshots written to $OUT"
