#!/usr/bin/env bash
# Writes a throwaway .env.local for CI: mock LLM and random secrets. Never used outside CI.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
target="${root}/.env.local"
if [[ -f "${target}" ]]; then
  echo "error: ${target} exists; ci-env.sh only creates a fresh one" >&2
  exit 1
fi
rand() { openssl rand -hex 32; }

umask 077
cat >"${target}" <<ENV
GEMINI_API_KEY=${GEMINI_API_KEY:-}
GEMINI_MODEL_SMART=${GEMINI_MODEL_SMART:-}
GEMINI_MODEL_FAST=${GEMINI_MODEL_FAST:-}
LLM_PROVIDER=${LLM_PROVIDER:-mock}
DEMO_PASSWORD=Ci-$(openssl rand -hex 12)
N8N_WEBHOOK_TOKEN=$(rand)
N8N_CALLER_SECRET=$(rand)
N8N_ENCRYPTION_KEY=$(rand)
N8N_OWNER_EMAIL=ci@example.invalid
N8N_OWNER_FIRST_NAME=CI
N8N_OWNER_LAST_NAME=Runner
N8N_OWNER_PASSWORD_HASH='unused-in-ci'
ENV
echo "wrote .env.local for CI (LLM_PROVIDER=${LLM_PROVIDER:-mock})"
