#!/usr/bin/env bash
# One command for local development: database + backend + UI, with prefixed logs.
#
#   ./scripts/dev.sh            start everything (Ctrl+C stops everything)
#   ./scripts/dev.sh --kill     first stop whatever is holding ports 8080 / 5173
#   ./scripts/dev.sh --reset-db wipe the local Postgres volume first (needed after a migration
#                               that was already applied locally is changed, e.g. V16)
#
# URLs: UI http://localhost:5173 (API mode, /api proxied) · API http://localhost:8080
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/profile-backend"
UI="$ROOT/profile-ui"
KILL=0
RESET_DB=0
for arg in "$@"; do
  case "$arg" in
    --kill) KILL=1 ;;
    --reset-db) RESET_DB=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)"; exit 2 ;;
  esac
done

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

# 1. Docker (OrbStack/Docker Desktop/Colima) must be running for Postgres + Redis.
if ! docker info >/dev/null 2>&1; then
  if [[ "$(uname)" == "Darwin" ]] && [[ -d /Applications/OrbStack.app ]]; then
    say "Starting OrbStack…"
    open -a OrbStack
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 1; done
  fi
  docker info >/dev/null 2>&1 || fail "Docker is not running. Start OrbStack / Docker Desktop / Colima and retry."
fi

# 2. Ports: never silently fight an old server.
for port in 8080 5173; do
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  [[ -z "$pids" ]] && continue
  if [[ "$KILL" == 1 ]]; then
    say "Stopping process on port $port ($pids)"
    kill $pids 2>/dev/null || true
    sleep 2
  else
    ps -o pid=,command= -p $pids | cut -c1-120 >&2
    fail "Port $port is in use (above). Stop it, or rerun with --kill."
  fi
done

# 3. Database + Redis.
cd "$BACKEND"
[[ -f .env ]] || fail "profile-backend/.env missing. Run: python3 profile-backend/scripts/setup-local.py"
if [[ "$RESET_DB" == 1 ]]; then
  say "Resetting local database volume"
  docker compose down -v
fi
say "Starting Postgres + Redis"
docker compose up -d --wait >/dev/null

# 4. Backend + UI with prefixed logs; Ctrl+C stops both.
prefix() { awk -v p="$1" '{ print p " " $0; fflush() }'; }
PIDS=()
cleanup() {
  trap - INT TERM EXIT
  say "Stopping…"
  for pid in "${PIDS[@]}"; do pkill -TERM -P "$pid" 2>/dev/null || true; kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

say "Starting backend on :8080"
( cd "$BACKEND" && sh scripts/dev.sh 2>&1 | prefix $'\033[35m[api]\033[0m' ) &
PIDS+=($!)

for _ in $(seq 1 120); do
  curl -fsS http://localhost:8080/api/health >/dev/null 2>&1 && break
  kill -0 "${PIDS[0]}" 2>/dev/null || fail "Backend exited during startup (see [api] logs above)."
  sleep 1
done
curl -fsS http://localhost:8080/api/health >/dev/null 2>&1 || fail "Backend did not become healthy within 120s."
say "Backend healthy"

say "Starting UI on :5173 (API mode)"
( cd "$UI" && npm run dev:backend 2>&1 | prefix $'\033[32m[ui] \033[0m' ) &
PIDS+=($!)

say "Ready: http://localhost:5173  (Ctrl+C stops everything)"
wait
