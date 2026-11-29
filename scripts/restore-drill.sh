#!/usr/bin/env bash
# Restore drill: decrypt a downloaded backup and restore it into a throwaway local postgres:17
# container, print row counts for key tables, then remove the container.
#
# Usage: scripts/restore-drill.sh backup-YYYYMMDDTHHMMSSZ.dump.gpg
#   Backups are encrypted to the owner's gpg public key; decryption uses the private key in your local
#   keyring and gpg prompts for its passphrase itself (nothing secret passes through this script or argv).
set -euo pipefail

if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "usage: $0 <backup.dump.gpg>" >&2
  exit 2
fi
BACKUP=$1

for tool in docker gpg; do
  command -v "$tool" >/dev/null || { echo "missing required tool: $tool" >&2; exit 2; }
done

WORK=$(mktemp -d)
NAME="restore-drill-$$"
cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

echo "Decrypting..."
gpg --yes --decrypt --output "$WORK/db.dump" "$BACKUP"

echo "Starting throwaway postgres:17 container..."
# No published ports and a random password: the container is reachable only through docker exec.
docker run -d --name "$NAME" -e POSTGRES_PASSWORD="$(head -c 18 /dev/urandom | base64 | tr -d '/+=')" \
  postgres:17 >/dev/null

for _ in $(seq 1 30); do
  if docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$NAME" pg_isready -U postgres >/dev/null

docker exec "$NAME" createdb -U postgres drill
docker cp "$WORK/db.dump" "$NAME:/tmp/db.dump"

echo "Restoring..."
# Supabase-specific roles/extensions may be missing locally, so non-fatal errors are tolerated.
docker exec "$NAME" pg_restore -U postgres -d drill --no-owner --no-privileges --exit-on-error=false /tmp/db.dump \
  || echo "pg_restore reported warnings (often missing Supabase roles); check the counts below."

echo
echo "Row counts:"
for table in accounts content_block site_release inquiries telemetry_event; do
  exists=$(docker exec "$NAME" psql -U postgres -d drill -X -A -t \
    -c "SELECT to_regclass('public.${table}') IS NOT NULL")
  if [ "$exists" = "t" ]; then
    count=$(docker exec "$NAME" psql -U postgres -d drill -X -A -t -c "SELECT count(*) FROM public.${table}")
    printf '  %-16s %s\n' "$table" "$count"
  else
    printf '  %-16s (not present)\n' "$table"
  fi
done

echo
echo "Drill finished; removing container."
