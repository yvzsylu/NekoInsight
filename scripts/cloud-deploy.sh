#!/usr/bin/env bash
# Owner only: deploys this repo to the linked Supabase Cloud project (supabase link --project-ref <ref>).
# Pushes migrations, every Edge Function, the function secrets from .env.local and the auth settings in
# deploy/cloud/supabase/config.jsonc. Secret values go through a 0600 temp file that is always deleted.
# Seed afterwards: scripts/with-cloud-env.sh npm run seed && scripts/with-cloud-env.sh npm run seed:reports
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "${root}"
[[ -f supabase/.temp/project-ref ]] || { echo "error: not linked; run supabase link --project-ref <ref>" >&2; exit 1; }
value_of() {
  local value
  value="$(grep -E "^${1}=" .env.local | head -n 1 | cut -d= -f2- || true)"
  value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
  printf '%s' "${value}"
}
for name in GEMINI_API_KEY GEMINI_MODEL_SMART GEMINI_MODEL_FAST N8N_CALLER_SECRET; do
  [[ -n "$(value_of "${name}")" ]] || { echo "error: ${name} is empty in .env.local" >&2; exit 1; }
done

echo "== migrations (+ seed.sql on the first push)"
supabase db push --remote --include-seed --yes

echo "== function secrets"
secrets="$(mktemp)"
trap 'rm -f "${secrets}"' EXIT
chmod 600 "${secrets}"
{
  for name in GEMINI_API_KEY GEMINI_MODEL_SMART GEMINI_MODEL_FAST N8N_CALLER_SECRET; do echo "${name}=$(value_of "${name}")"; done
  echo "LLM_PROVIDER=gemini"
  echo "CONSOLE_ORIGIN=http://localhost:3000"
  # Free-tier Gemini: the first 20 questions a day (all projects together) use the smart model,
  # later ones the fast model. AI_RATE_LIMIT_PER_MINUTE keeps its default (10 per user) as spam protection.
  echo "AI_SMART_DAILY_BUDGET=20"
} > "${secrets}"
supabase secrets set --env-file "${secrets}" --yes

echo "== edge functions"
supabase functions deploy --use-api --yes

echo "== auth settings"
scripts/cloud-config.sh --yes
