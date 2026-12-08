#!/usr/bin/env bash
# Runs a command with .env.local plus the local Supabase URL and keys
# (from `supabase status`) in its environment. Prints nothing itself.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
set -a
# shellcheck disable=SC1091
source "${root}/.env.local"
set +a

status="$(cd "${root}" && supabase status -o env 2>/dev/null)" || {
  echo "error: local Supabase is not running (run make up)" >&2
  exit 1
}
eval "$(printf '%s\n' "${status}" | sed -n \
  -e 's/^API_URL=/export SUPABASE_URL=/p' \
  -e 's/^SECRET_KEY=/export SUPABASE_SECRET_KEY=/p' \
  -e 's/^PUBLISHABLE_KEY=/export SUPABASE_PUBLISHABLE_KEY=/p' \
  -e 's/^DB_URL=/export SUPABASE_DB_URL=/p')"

exec "$@"
