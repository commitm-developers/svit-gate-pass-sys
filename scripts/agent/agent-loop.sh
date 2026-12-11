#!/usr/bin/env bash
# Usage: EPIC=E1-auth bash scripts/agent/agent-loop.sh [max-issues]
#   DRY_RUN=1            only show which issue would be picked
#   INCLUDE_SECURITY=1   also allow issues labelled security-review (off by default)
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
[ -f scripts/agent/agent.env ] && set -a && . scripts/agent/agent.env && set +a

MAX="${1:-1}"
MAX_OPEN_PRS="${MAX_OPEN_PRS:-2}"
EPIC_ARG=(); [ -n "${EPIC:-}" ] && EPIC_ARG=(--epic "$EPIC")
SEC_ARG=();  [ "${INCLUDE_SECURITY:-}" = "1" ] && SEC_ARG=(--include-security)

for i in $(seq 1 "$MAX"); do
  echo "=== Run $i of $MAX ==="

  OPEN="$(gh pr list --author "@me" --state open --json number --jq length)"
  if [ "$OPEN" -ge "$MAX_OPEN_PRS" ]; then
    echo "Stopping: you already have $OPEN open PRs waiting for review (limit $MAX_OPEN_PRS)."; break
  fi

  PICK="$(node scripts/agent/pick-issue.mjs "${EPIC_ARG[@]}" "${SEC_ARG[@]}")" || {
    echo "Nothing eligible right now:"; echo "$PICK"; break; }
  NUM="$(printf '%s' "$PICK" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).issue.number')"
  echo "Picked: $(printf '%s' "$PICK" | node -p 'const j=JSON.parse(require("fs").readFileSync(0,"utf8")); j.issue.title')"

  [ "${DRY_RUN:-}" = "1" ] && { echo "(dry run, stopping)"; break; }
  bash scripts/agent/run-one.sh "$NUM" || { echo "Stopping: run failed."; break; }
done
