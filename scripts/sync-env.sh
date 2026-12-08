#!/usr/bin/env bash
# Distribute values from the root .env.local to the env files that each
# runtime reads. Prints key names only, never values.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
source_file="${root}/.env.local"

if [[ ! -f "${source_file}" ]]; then
  echo "error: ${source_file} not found (copy .env.example to .env.local first)" >&2
  exit 1
fi

# Value of KEY in .env.local, verbatim (quotes kept), empty if missing.
value_of() {
  grep -E "^${1}=" "${source_file}" | head -n 1 | cut -d= -f2- || true
}

missing=()

# write_env TARGET "DEST_KEY=SOURCE_KEY" ... ; a pair "KEY=literal:VALUE" writes a fixed value.
write_env() {
  local target="$1"
  shift
  local tmp
  tmp="$(mktemp)"
  local pair dest src val
  for pair in "$@"; do
    dest="${pair%%=*}"
    src="${pair#*=}"
    if [[ "${src}" == literal:* ]]; then
      val="${src#literal:}"
    else
      val="$(value_of "${src}")"
      if [[ -z "${val}" || "${val}" == "''" ]]; then
        missing+=("${src}")
      fi
    fi
    printf '%s=%s\n' "${dest}" "${val}" >>"${tmp}"
  done
  mkdir -p "$(dirname "${target}")"
  install -m 600 "${tmp}" "${target}"
  rm -f "${tmp}"
  echo "wrote ${target#"${root}"/} ($# keys)"
}

write_env "${root}/supabase/functions/.env" \
  GEMINI_API_KEY=GEMINI_API_KEY \
  GEMINI_MODEL_SMART=GEMINI_MODEL_SMART \
  GEMINI_MODEL_FAST=GEMINI_MODEL_FAST \
  LLM_PROVIDER=LLM_PROVIDER \
  N8N_CALLER_SECRET=N8N_CALLER_SECRET \
  "CONSOLE_ORIGIN=literal:http://localhost:3000"

write_env "${root}/automation/n8n/.env" \
  N8N_ENCRYPTION_KEY=N8N_ENCRYPTION_KEY \
  N8N_WEBHOOK_TOKEN=N8N_WEBHOOK_TOKEN \
  N8N_CALLER_SECRET=N8N_CALLER_SECRET \
  "N8N_INSTANCE_OWNER_MANAGED_BY_ENV=literal:true" \
  N8N_INSTANCE_OWNER_EMAIL=N8N_OWNER_EMAIL \
  N8N_INSTANCE_OWNER_FIRST_NAME=N8N_OWNER_FIRST_NAME \
  N8N_INSTANCE_OWNER_LAST_NAME=N8N_OWNER_LAST_NAME \
  N8N_INSTANCE_OWNER_PASSWORD_HASH=N8N_OWNER_PASSWORD_HASH

if ((${#missing[@]} > 0)); then
  echo "warning: empty in .env.local: ${missing[*]}" >&2
fi
