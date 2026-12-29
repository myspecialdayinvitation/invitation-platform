#!/usr/bin/env bash
# LOCAL DEVELOPMENT ONLY - creates an admin user in the LOCAL Supabase stack.
#
#   email:    admin@local.test
#   password: LocalDevOnly-2026   (local-only; never used anywhere else)
#
# The script refuses to run against anything except 127.0.0.1/localhost.
# Production: create the real admin (myspecialday.invitation@gmail.com) in the
# Supabase dashboard (Authentication -> Users -> Add user). The
# handle_new_user() trigger makes that email super_admin automatically.
set -euo pipefail
cd "$(dirname "$0")/.."

EMAIL="${DEV_ADMIN_EMAIL:-admin@local.test}"
PASSWORD="${DEV_ADMIN_PASSWORD:-LocalDevOnly-2026}"
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"

eval "$(npx --no-install supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
: "${API_URL:?local Supabase is not running - run: npx supabase start}"
: "${SERVICE_ROLE_KEY:?could not read local service role key}"

case "$API_URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "Refusing to run: API_URL ($API_URL) is not local." >&2; exit 1 ;;
esac

status=$(curl -s -o /tmp/dev-admin.json -w '%{http_code}' -X POST "$API_URL/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"email_confirm\":true}")
if [[ "$status" == "200" || "$status" == "201" ]]; then
  echo "Created $EMAIL"
elif grep -qi 'already' /tmp/dev-admin.json; then
  echo "$EMAIL already exists"
else
  echo "Failed to create user (HTTP $status):" >&2; cat /tmp/dev-admin.json >&2; exit 1
fi
rm -f /tmp/dev-admin.json

SQL="update public.profiles set role = 'admin', display_name = coalesce(display_name, 'Local Admin') where lower(email) = lower('$EMAIL');"
if command -v psql >/dev/null 2>&1; then
  psql "$DB_URL" -X -q -c "$SQL"
else
  docker exec -i supabase_db_invitation-platform psql -U postgres -d postgres -X -q -c "$SQL"
fi
echo "Promoted $EMAIL to admin (LOCAL ONLY). Password: $PASSWORD"
