#!/usr/bin/env bash
# Pushes deploy/cloud/supabase/config.jsonc (auth settings only) to the linked Supabase Cloud project.
# Usage: scripts/cloud-config.sh [--yes]   (without --yes it only shows the diff)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
workdir="${root}/deploy/cloud"
if [[ ! -f "${root}/supabase/.temp/project-ref" ]]; then
  echo "error: not linked; run supabase link --project-ref <ref> first" >&2
  exit 1
fi
mkdir -p "${workdir}/supabase/.temp"
# The CLI finds the linked project through supabase/.temp in the working directory.
for file in project-ref linked-project.json; do
  if [[ -f "${root}/supabase/.temp/${file}" ]]; then cp "${root}/supabase/.temp/${file}" "${workdir}/supabase/.temp/"; fi
done

if [[ "${1:-}" == "--yes" ]]; then
  supabase --workdir "${workdir}" config push --yes
else
  supabase --workdir "${workdir}" config diff
fi
