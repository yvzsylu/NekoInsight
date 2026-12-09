#!/usr/bin/env bash
# Runs a command with the linked Supabase Cloud project's env (URL, keys, pooler DB URL) and the
# cloud demo password, for seeding and smoke tests. Keys are read from the CLI and never written.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
# Reads NAME=value from .env.local, dropping one pair of surrounding quotes.
value_of() {
  local value
  value="$(grep -E "^${1}=" "${root}/.env.local" | head -n 1 | cut -d= -f2- || true)"
  value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
  printf '%s' "${value}"
}
ref="$(cat "${root}/supabase/.temp/project-ref")"
keys="$(supabase projects api-keys --project-ref "${ref}" --reveal --output json 2>/dev/null)"
key_of() {
  KEYS="${keys}" python3 -I -c 'import json,os,sys
raw=os.environ["KEYS"].strip(); d=json.loads(raw if raw.startswith("[") else raw.splitlines()[-1])
d=d if isinstance(d,list) else d.get("keys", d)
print(next(k["api_key"] for k in d if k.get("type")==sys.argv[1]))' "$1"
}
db_url="$(POOLER="$(cat "${root}/supabase/.temp/pooler-url")" PASSWORD="$(value_of SUPABASE_DB_PASSWORD)" python3 -I -c '
import os, urllib.parse
user, host = os.environ["POOLER"].split("://", 1)[1].split("@", 1)
password = urllib.parse.quote(os.environ["PASSWORD"], safe="")
print("postgresql://" + user + ":" + password + "@" + host)')"

export SUPABASE_URL="https://${ref}.supabase.co"
export SUPABASE_PUBLISHABLE_KEY="$(key_of publishable)"
export SUPABASE_SECRET_KEY="$(key_of secret)"
export SUPABASE_DB_URL="${db_url}"
export DEMO_PASSWORD="$(value_of CLOUD_DEMO_PASSWORD)" DEMO_OWNER_PASSWORD="$(value_of CLOUD_ADMIN_PASSWORD)"
export NEXT_PUBLIC_SUPABASE_URL="${SUPABASE_URL}" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY}"
if [[ -z "${DEMO_PASSWORD}" || -z "${DEMO_OWNER_PASSWORD}" ]]; then
  echo "error: set CLOUD_DEMO_PASSWORD and CLOUD_ADMIN_PASSWORD in .env.local" >&2
  exit 1
fi
exec "$@"
