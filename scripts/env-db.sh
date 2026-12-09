#!/usr/bin/env bash
# Writes the n8n webhook URL and token from .env.local into the local database's Vault.
# Re-run after `supabase db reset` (make reset does it).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
value_of() { grep -E "^${1}=" "${root}/.env.local" | head -n 1 | cut -d= -f2- || true; }

token="$(value_of N8N_WEBHOOK_TOKEN)"
url="$(value_of N8N_WEBHOOK_URL)"
url="${url:-http://host.docker.internal:5678/webhook}"

if [[ ! "${token}" =~ ^[A-Za-z0-9_-]{32,}$ ]]; then
  echo "error: N8N_WEBHOOK_TOKEN in .env.local must be at least 32 letters, digits, '-' or '_'" >&2
  exit 1
fi
if [[ ! "${url}" =~ ^https?://[A-Za-z0-9._:/-]+$ ]]; then
  echo "error: N8N_WEBHOOK_URL is not a plain http(s) URL" >&2
  exit 1
fi

project_id="$(grep -Eo '"project_id": *"[^"]+"' "${root}/supabase/config.jsonc" | head -n 1 | cut -d'"' -f4)"
# Values go through stdin so they never appear in a process list.
{
  printf "\\\\set webhook_url '%s'\n\\\\set webhook_token '%s'\n" "${url}" "${token}"
  cat "${root}/automation/n8n/scripts/vault-secrets.sql"
} | docker exec -i "supabase_db_${project_id}" psql -U postgres -q -X -o /dev/null
echo "stored n8n webhook URL and token in Vault (${url})"
