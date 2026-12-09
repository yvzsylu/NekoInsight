#!/usr/bin/env bash
# Runs the mobile integration test on a booted iOS Simulator against the local stack and saves
# a screenshot at every checkpoint the test prints. Usage: scripts/with-local-env.sh scripts/mobile-e2e.sh [out-dir]
# MOBILE_CONFIG=config/cloud.json runs it against the shared cloud project instead (make mobile-e2e-cloud).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-${root}/.tmp/mobile-e2e}"
mkdir -p "${out}"
: "${DEMO_PASSWORD:?DEMO_PASSWORD is required (run through scripts/with-local-env.sh)}"
device="$(xcrun simctl list devices booted | sed -n 's/.*(\([0-9A-F-]\{36\}\)) (Booted).*/\1/p' | head -1)"
[[ -n "${device}" ]] || { echo "error: no booted iOS Simulator" >&2; exit 1; }
config="${MOBILE_CONFIG:-config/local.json}"
if [[ "${config}" == "config/local.json" ]]; then "${root}/scripts/mobile-env.sh" >/dev/null; fi

log="${out}/run.log"
cd "${root}/apps/mobile"
flutter test integration_test/app_test.dart -d "${device}" \
  --dart-define-from-file="${config}" --dart-define=DEMO_PASSWORD="${DEMO_PASSWORD}" >"${log}" 2>&1 &
pid=$!
seen=""
while kill -0 "${pid}" 2>/dev/null; do
  for name in $(sed -n 's/.*CHECKPOINT:\([a-z-]*\).*/\1/p' "${log}"); do
    case " ${seen} " in *" ${name} "*) ;; *)
      sleep 1
      xcrun simctl io "${device}" screenshot "${out}/${name}.png" >/dev/null 2>&1 && echo "screenshot ${name}"
      seen="${seen} ${name}"
    esac
  done
  sleep 0.5
done
wait "${pid}" && status=0 || status=$?
grep -E "All tests passed|Some tests failed|EXCEPTION|Expected|Actual|timed out" "${log}" | head -20
exit "${status}"
