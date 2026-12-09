#!/usr/bin/env bash
# Runs supabase/functions/tests/integration.test.ts against `supabase functions serve`
# with LLM_PROVIDER=mock. A functions server started by `make up` is stopped for the run
# and started again afterwards.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "${root}"
mkdir -p .tmp
pid_file=.tmp/functions.pid
mock_env=.tmp/functions.mock.env
mock_log=.tmp/functions.mock.log

was_running=false
if [[ -f "${pid_file}" ]] && kill -0 "$(cat "${pid_file}")" 2>/dev/null; then
  was_running=true
  kill "$(cat "${pid_file}")"
  rm -f "${pid_file}"
  sleep 2
fi

# Same settings as the normal server, but the mock LLM provider.
grep -v '^LLM_PROVIDER=' supabase/functions/.env >"${mock_env}"
echo 'LLM_PROVIDER=mock' >>"${mock_env}"

supabase functions serve --env-file "${mock_env}" >"${mock_log}" 2>&1 &
serve_pid=$!

cleanup() {
  kill "${serve_pid}" 2>/dev/null || true
  wait "${serve_pid}" 2>/dev/null || true
  rm -f "${mock_env}"
  if [[ "${was_running}" == true ]]; then
    sleep 2
    nohup supabase functions serve --env-file supabase/functions/.env >.tmp/functions.log 2>&1 &
    echo $! >"${pid_file}"
    echo "functions server restored (pid $(cat "${pid_file}"))"
  fi
}
trap cleanup EXIT

api="$(supabase status -o env | sed -n 's/^API_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
for _ in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' -X OPTIONS "${api}/functions/v1/report-agent" || true)"
  [[ "${code}" == "200" || "${code}" == "204" ]] && break
  sleep 1
done

NEKOINSIGHT_INTEGRATION=1 scripts/with-local-env.sh sh -c \
  'cd supabase/functions && deno test --allow-env --allow-read --allow-net tests/integration.test.ts'
