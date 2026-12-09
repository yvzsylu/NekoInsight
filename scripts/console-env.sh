#!/usr/bin/env bash
# Writes apps/console/.env.local with the public values the console needs
# (API URL and publishable key) from the running local stack. Never secrets.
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

printf 'NEXT_PUBLIC_SUPABASE_URL=%s\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=%s\n' "${url}" "${key}" >"${root}/apps/console/.env.local"
echo "wrote apps/console/.env.local (2 public keys)"
