#!/usr/bin/env bash
# Runs every check. Prints a short summary to paste into docs/evidence/<slice>/handoff.md.
# The full output goes to a temporary log that is not committed.
# Usage: npm run verify [-- <log file>]
# Skip e2e with SKIP_E2E=1. Use the installed Chrome with PW_CHANNEL=chrome.
set -uo pipefail

tmp="${TMPDIR:-/tmp}"; tmp="${tmp%/}"
log="${1:-$(mktemp "${tmp}/pak-mud-verify.XXXXXX")}"
checks=("npm run lint" "npm run typecheck" "npm test" "npm run build" "npm audit --omit=dev")
[[ "${SKIP_E2E:-}" == "1" ]] || checks+=("npm run test:e2e")

# Lines worth quoting: test counts and the audit result.
SUMMARY_PATTERN='Tests +[0-9]+ (passed|failed)|[0-9]+ (passed|failed) \(|found [0-9]+ vulnerabilit|[0-9]+ vulnerabilit'

commit="$(git rev-parse --short HEAD)$(git diff --quiet HEAD || echo ' (uncommitted changes)')"
echo "commit=${commit}" > "$log"
echo "verify at ${commit}"

failed=0
for check in "${checks[@]}"; do
  section="$(mktemp "${tmp}/pak-mud-check.XXXXXX")"
  if ${check} > "$section" 2>&1; then result="PASS"; else result="FAIL"; failed=1; fi
  { echo "### ${check}: ${result}"; cat "$section"; } >> "$log"
  detail="$(grep -E "$SUMMARY_PATTERN" "$section" | tail -1 | sed -E 's/^ +//')"
  rm -f "$section"
  echo "${result}  ${check}${detail:+  (${detail})}"
done

echo "full log: ${log}"
exit "$failed"
