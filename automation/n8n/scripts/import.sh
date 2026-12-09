#!/usr/bin/env bash
# Imports the n8n credentials and workflows into the running local n8n and publishes the workflows.
# Credentials are built from .env.local and `supabase status`, piped into the container and
# deleted right after import, so no secret is written to the repository or the host disk.
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
compose=(docker compose -f "${root}/automation/n8n/docker-compose.yml" --env-file "${root}/automation/n8n/.env")
container="$("${compose[@]}" ps -q n8n)"
if [[ -z "${container}" ]]; then
  echo "error: n8n is not running (make up)" >&2
  exit 1
fi

value_of() { grep -E "^${1}=" "${root}/.env.local" | head -n 1 | cut -d= -f2- || true; }
webhook_token="$(value_of N8N_WEBHOOK_TOKEN)"
caller_secret="$(value_of N8N_CALLER_SECRET)"
secret_key="$(supabase status -o env 2>/dev/null | sed -n 's/^SECRET_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
for name in webhook_token caller_secret secret_key; do
  if [[ -z "${!name}" ]]; then
    echo "error: ${name} is empty (check .env.local and supabase status)" >&2
    exit 1
  fi
done

credentials="$(
  WEBHOOK_TOKEN="${webhook_token}" CALLER_SECRET="${caller_secret}" SECRET_KEY="${secret_key}" python3 -I -c '
import json, os
server = {"headers": {"apikey": os.environ["SECRET_KEY"], "x-nekoinsight-caller": os.environ["CALLER_SECRET"]}}
print(json.dumps([
  {"id": "nekoMailpitSmtp1", "name": "Mailpit SMTP", "type": "smtp",
   "data": {"user": "", "password": "", "host": "mailpit", "port": 1025, "secure": False, "disableStartTls": True}},
  {"id": "nekoServerAuth01", "name": "NekoInsight server", "type": "httpCustomAuth",
   "data": {"json": json.dumps(server)}},
  {"id": "nekoWebhookTok01", "name": "NekoInsight webhook token", "type": "httpHeaderAuth",
   "data": {"name": "x-neko-webhook-token", "value": os.environ["WEBHOOK_TOKEN"]}},
]))'
)"

n8n() { docker exec -u node "${container}" n8n "$@"; }
printf '%s' "${credentials}" | docker exec -i -u node "${container}" sh -c 'umask 077; cat > /tmp/neko-credentials.json'
trap 'docker exec -u node "${container}" rm -f /tmp/neko-credentials.json' EXIT
n8n import:credentials --input=/tmp/neko-credentials.json
n8n import:workflow --separate --input=/workflows

for id in $(python3 -I -c 'import json,sys,glob; [print(json.load(open(p))["id"]) for p in sorted(glob.glob(sys.argv[1] + "/*.json"))]' "${root}/automation/n8n/workflows"); do
  n8n publish:workflow --id="${id}"
done

# Restart so the published versions are live before the script returns.
"${compose[@]}" restart n8n >/dev/null
for _ in $(seq 1 30); do
  [[ "$(docker inspect -f '{{.State.Health.Status}}' "${container}")" == healthy ]] && break
  sleep 2
done
echo "n8n credentials and workflows imported and published"
