#!/usr/bin/env bash
# Runs every check and writes the full output to docs/evidence/<slice>/<file> (default 06-final.txt).
# Prints one PASS/FAIL line per check, so the full logs stay out of the terminal.
# Usage: scripts/verify.sh <slice> [file]   e.g. scripts/verify.sh slice-3
# Skip e2e with SKIP_E2E=1. Use the installed Chrome with PW_CHANNEL=chrome.
set -uo pipefail

slice="${1:?usage: scripts/verify.sh <slice> [file]}"
out="docs/evidence/${slice}/${2:-06-final.txt}"
mkdir -p "$(dirname "$out")"

checks=("npm run lint" "npm run typecheck" "npm test" "npm run build" "npm audit --omit=dev")
[[ "${SKIP_E2E:-}" == "1" ]] || checks+=("npm run test:e2e")

failed=0
{
  echo "commit=$(git rev-parse --short HEAD)$(git diff --quiet HEAD || echo ' (uncommitted changes)')"
  echo "date=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$out"

for check in "${checks[@]}"; do
  echo "### ${check}" >> "$out"
  if ${check} >> "$out" 2>&1; then
    result="PASS"
  else
    result="FAIL"
    failed=1
  fi
  echo "### ${check}: ${result}" >> "$out"
  echo "${result}  ${check}"
done

echo "log: ${out}"
exit "$failed"
