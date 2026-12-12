#!/usr/bin/env bash
# Usage: bash scripts/agent/agent-loop.sh [max-issues]
#   EPIC=E3-gatepass      only this feature (default: all epics, best next issue first)
#   WAIT_FOR_MERGE=1      after each PR, wait until a HUMAN merges it, then continue (true "one by one")
#   INCLUDE_SECURITY=1    also allow issues labelled security-review (extra rules + Lead review apply)
#   DRY_RUN=1             only show which issue would be picked
#   touch .agent/STOP     stops the loop cleanly before the next issue
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
[ -f scripts/agent/agent.env ] && set -a && . scripts/agent/agent.env && set +a

MAX="${1:-1}"
MAX_OPEN_PRS="${MAX_OPEN_PRS:-2}"
WAIT_MINUTES="${WAIT_MINUTES:-240}"
POLL_SECONDS="${POLL_SECONDS:-90}"
EPIC_ARG=(); [ -n "${EPIC:-}" ] && EPIC_ARG=(--epic "$EPIC")
SEC_ARG=();  [ -n "${INCLUDE_SECURITY:-}" ] && SEC_ARG=(--include-security)
mkdir -p .agent
rm -f .agent/STOP
CREATED=()

wait_for_merge() {
  local url="$1" waited=0 state
  echo "Waiting for a human to review and merge: $url"
  echo "(Ctrl+C or 'touch .agent/STOP' to stop. Timeout ${WAIT_MINUTES} min.)"
  while :; do
    state="$(gh pr view "$url" --json state --jq .state 2>/dev/null || echo UNKNOWN)"
    case "$state" in
      MERGED) echo "Merged."; return 0 ;;
      CLOSED) echo "PR was closed without merging."; return 1 ;;
    esac
    [ -f .agent/STOP ] && { echo "STOP file found."; return 2; }
    [ $((waited / 60)) -ge "$WAIT_MINUTES" ] && { echo "Timed out waiting for merge."; return 3; }
    sleep "$POLL_SECONDS"; waited=$((waited + POLL_SECONDS))
  done
}

for i in $(seq 1 "$MAX"); do
  echo; echo "=== Run $i of $MAX ==="
  [ -f .agent/STOP ] && { echo "STOP file found. Stopping."; break; }

  OPEN="$(gh pr list --author "@me" --state open --json number --jq length)"
  if [ "$OPEN" -ge "$MAX_OPEN_PRS" ]; then
    echo "Stopping: you already have $OPEN open PRs waiting for review (limit $MAX_OPEN_PRS)."; break
  fi

  git checkout develop >/dev/null 2>&1 && git pull --ff-only origin develop >/dev/null 2>&1

  PICK="$(node scripts/agent/pick-issue.mjs "${EPIC_ARG[@]}" "${SEC_ARG[@]}")" || {
    echo "Nothing eligible right now:"; echo "$PICK"; break; }
  NUM="$(printf '%s' "$PICK" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).issue.number')"
  echo "Picked: $(printf '%s' "$PICK" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).issue.title')"

  [ -n "${DRY_RUN:-}" ] && { echo "(dry run, stopping)"; break; }

  bash scripts/agent/run-one.sh "$NUM" 2>&1 | tee .agent/last-run.txt
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "Stopping: run failed. See the message above."; break; }

  URL="$(grep -Eo 'https://github.com/[^ ]+/pull/[0-9]+' .agent/last-run.txt | tail -1)"
  [ -n "$URL" ] && CREATED+=("$URL")

  if [ -n "${WAIT_FOR_MERGE:-}" ] && [ -n "$URL" ]; then
    wait_for_merge "$URL" || { echo "Stopping: PR not merged."; break; }
  fi
done

echo; echo "=== Summary: ${#CREATED[@]} PR(s) opened ==="
for u in "${CREATED[@]:-}"; do [ -n "$u" ] && echo "  $u"; done
exit 0
