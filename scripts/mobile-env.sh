#!/usr/bin/env bash
# Writes the mobile app's --dart-define-from-file configs with the public values it needs
# (API URL and publishable key) from the running local stack. Never secrets.
#   apps/mobile/config/local.json          iOS Simulator (the host is 127.0.0.1)
#   apps/mobile/config/local-android.json  Android emulator (the host is 10.0.2.2)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
status="$(cd "${root}" && supabase status -o env 2>/dev/null)" || {
  echo "error: local Supabase is not running (run make up)" >&2
  exit 1
}
value() { printf '%s\n' "${status}" | sed -n "s/^${1}=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p"; }
url="$(value API_URL)"
key="$(value PUBLISHABLE_KEY)"
if [[ -z "${url}" || "${key}" != sb_publishable_* ]]; then
  echo "error: could not read the API URL or a publishable key from supabase status" >&2
  exit 1
fi

write() { printf '{\n  "SUPABASE_URL": "%s",\n  "SUPABASE_PUBLISHABLE_KEY": "%s"\n}\n' "$2" "${key}" >"${root}/apps/mobile/config/$1"; }
write local.json "${url}"
write local-android.json "${url/127.0.0.1/10.0.2.2}"
echo "wrote apps/mobile/config/local.json and local-android.json (2 public keys)"
