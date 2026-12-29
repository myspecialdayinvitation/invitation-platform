#!/usr/bin/env bash
# Applies ONE migration file to the remote Supabase project via the Management API
# and records it in supabase_migrations.schema_migrations (in the same request).
# Usage: SUPABASE_ACCESS_TOKEN=... scripts/apply-remote-migration.sh supabase/migrations/<file>.sql
set -euo pipefail
PROJECT_REF="${PROJECT_REF:-wqydewbxutnlazshutxq}"
f="$1"
base="$(basename "$f" .sql)"
version="${base%%_*}"
name="${base#*_}"
: "${SUPABASE_ACCESS_TOKEN:?SUPABASE_ACCESS_TOKEN is required}"

exists=$(curl -sf -X POST "https://api.supabase.com/v1/projects/$PROJECT_REF/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' \
  -d "$(jq -n --arg v "$version" '{query: ("select count(*)::int as n from supabase_migrations.schema_migrations where version = '"'"'" + $v + "'"'"'")}')" | jq '.[0].n')
if [[ "$exists" != "0" ]]; then echo "$version already applied - skipping"; exit 0; fi

sql="begin;
$(cat "$f")
insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name');
commit;"
resp=$(curl -s -w '\n%{http_code}' -X POST "https://api.supabase.com/v1/projects/$PROJECT_REF/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' \
  -d "$(jq -n --arg q "$sql" '{query: $q}')")
code=$(tail -n1 <<<"$resp")
if [[ "$code" != 2* ]]; then echo "FAILED ($code): $(head -n -1 <<<"$resp")" >&2; exit 1; fi
echo "Applied $version ($name)"
