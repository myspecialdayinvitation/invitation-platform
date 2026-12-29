#!/usr/bin/env bash
# Runs the pgTAP database tests against the LOCAL Supabase stack.
# Requires: `npx supabase start` to be running. Uses host psql when available,
# otherwise psql inside the local Supabase DB container.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_invitation-platform}"
FAILED=0

run_file() {
  local file="$1"
  if command -v psql >/dev/null 2>&1; then
    psql "$DB_URL" -X -q -t -v ON_ERROR_STOP=1 -f "$file"
  else
    docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -t -v ON_ERROR_STOP=1 < "$file"
  fi
}

for f in supabase/tests/*.test.sql; do
  echo "== $f"
  out="$(run_file "$f" 2>&1)" || { echo "$out"; echo "ERROR running $f"; FAILED=1; continue; }
  echo "$out"
  if grep -qE '^\s*not ok|Looks like you failed|# Looks like you planned' <<<"$out"; then
    FAILED=1
  fi
done

if [[ $FAILED -ne 0 ]]; then
  echo "DATABASE TESTS FAILED"
  exit 1
fi
echo "All database tests passed."
