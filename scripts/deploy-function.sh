#!/usr/bin/env bash
# Deploys ONE Edge Function (plus supabase/functions/_shared) to the remote
# project through the Supabase Management API (multipart upload).
# Equivalent to `supabase functions deploy <name> --no-verify-jwt`, for
# environments where the CLI cannot be used.
# Usage: SUPABASE_ACCESS_TOKEN=... scripts/deploy-function.sh submit-rsvp
set -euo pipefail
PROJECT_REF="${PROJECT_REF:-wqydewbxutnlazshutxq}"
name="$1"
: "${SUPABASE_ACCESS_TOKEN:?SUPABASE_ACCESS_TOKEN is required}"
cd "$(dirname "$0")/../supabase/functions"
[[ -f "$name/index.ts" ]] || { echo "supabase/functions/$name/index.ts not found" >&2; exit 1; }

metadata=$(jq -nc --arg n "$name" \
  '{name: $n, entrypoint_path: ($n + "/index.ts"), import_map_path: ($n + "/deno.json"), verify_jwt: false}')
args=(-F "metadata=$metadata;type=application/json")
while IFS= read -r f; do
  args+=(-F "file=@$f;filename=$f")
done < <(find "$name" _shared -type f \( -name '*.ts' -o -name '*.json' \) ! -name '*.test.ts' | sort)

resp=$(curl -s -w '\n%{http_code}' -X POST \
  "https://api.supabase.com/v1/projects/$PROJECT_REF/functions/deploy?slug=$name" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" "${args[@]}")
code=$(tail -n1 <<<"$resp")
body=$(head -n -1 <<<"$resp")
if [[ "$code" != 2* ]]; then echo "FAILED ($code): $body" >&2; exit 1; fi
echo "$body" | jq -c '{slug, version, status, verify_jwt}'
