#!/usr/bin/env bash
# Usage: bash scripts/agent/run-one.sh <issue-number>
# One issue, start to finish: claim -> branch -> agent -> verify -> push -> PR.
set -euo pipefail

N="${1:?Usage: run-one.sh <issue-number>}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

[ -f scripts/agent/agent.env ] && set -a && . scripts/agent/agent.env && set +a
: "${AGENT_CMD:?Create scripts/agent/agent.env from agent.env.example}"
MAX_DIFF_LINES="${MAX_DIFF_LINES:-800}"

mkdir -p .agent/logs
LOG=".agent/logs/issue-$N-$(date +%Y%m%d-%H%M%S).log"
PR_BODY=".agent/pr-body-$N.md"
CLAIMED=0

fail() {
  echo "FAILED: $1" >&2
  if [ "$CLAIMED" = 1 ]; then
    gh issue edit "$N" --remove-assignee "@me" --remove-label in-progress --add-label agent-failed >/dev/null 2>&1 || true
    gh issue comment "$N" --body "Agent run stopped: $1. Branch kept locally on the runner's machine for inspection. Remove the agent-failed label to let agents try again." >/dev/null 2>&1 || true
  fi
  git checkout develop >/dev/null 2>&1 || true
  echo "Log: $LOG" >&2
  exit 1
}

# ---------- preflight ----------
command -v gh >/dev/null && command -v node >/dev/null || { echo "gh and node are required" >&2; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Run: gh auth login" >&2; exit 1; }
LABELS_PRESENT="$(gh label list --limit 200 --json name --jq '.[].name' 2>/dev/null)" || { echo "Could not list GitHub labels (check gh auth)." >&2; exit 1; }
for label in in-progress agent-failed agent-authored needs-human-review agent-skip; do
  printf '%s\n' "$LABELS_PRESENT" | grep -qx "$label" || { echo "Missing GitHub label '$label'. Run once: bash scripts/agent/create-agent-labels.sh" >&2; exit 1; }
done
[ -z "$(git status --porcelain)" ] || { echo "Working tree is not clean. Commit or stash first." >&2; exit 1; }

# ---------- re-check eligibility (someone may have started it meanwhile) ----------
git fetch origin --prune >/dev/null 2>&1
SEC_ARG=()
[ "${INCLUDE_SECURITY:-}" = "1" ] && SEC_ARG=(--include-security)
node scripts/agent/pick-issue.mjs --issue "$N" "${SEC_ARG[@]}" >/dev/null \
  || { echo "Issue #$N is no longer eligible (claimed, has a PR/branch, or blocked)." >&2; exit 1; }

TITLE="$(gh issue view "$N" --json title --jq .title)"
ID="$(printf '%s' "$TITLE" | sed -nE 's/^\[([A-Za-z0-9-]+)\].*/\1/p' | tr 'a-z' 'A-Z')"
[ -n "$ID" ] || { echo "Issue title must start with [ISSUE-ID]" >&2; exit 1; }
SLUG="$(printf '%s' "$TITLE" | sed -E 's/^\[[^]]*\][[:space:]]*//' | tr 'A-Z' 'a-z' \
        | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-40 | sed -E 's/-+$//')"
BRANCH="feature/$(printf '%s' "$ID" | tr 'A-Z' 'a-z')-$SLUG"

# ---------- claim ----------
gh issue edit "$N" --add-assignee "@me" --add-label in-progress >/dev/null
CLAIMED=1
ASSIGNEES="$(gh issue view "$N" --json assignees --jq '.assignees | length')"
[ "$ASSIGNEES" = 1 ] || fail "someone else claimed #$N at the same time"

# ---------- branch ----------
git checkout develop >/dev/null 2>&1
git pull --ff-only origin develop >/dev/null 2>&1 || fail "could not fast-forward develop"
git checkout -b "$BRANCH" >/dev/null 2>&1 || fail "branch $BRANCH already exists locally"
echo "Working on #$N [$ID] on $BRANCH"

# ---------- agent ----------
PROMPT="$(sed -e "s|{{ISSUE_NUMBER}}|$N|g" -e "s|{{ISSUE_ID}}|$ID|g" \
              -e "s|{{BRANCH}}|$BRANCH|g" -e "s|{{PR_BODY_PATH}}|$PR_BODY|g" scripts/agent/prompt.md)"
printf '%s' "$PROMPT" | bash -c "$AGENT_CMD" >"$LOG" 2>&1 || fail "agent command exited with an error"
grep -q "STATUS: DONE" "$LOG" || fail "agent did not finish with STATUS: DONE ($(grep -o 'STATUS: BLOCKED.*' "$LOG" | tail -1))"

# ---------- verify (we do not trust the agent's word) ----------
[ -z "$(git status --porcelain)" ] || fail "uncommitted changes left in the working tree"
git fetch origin develop >/dev/null 2>&1
CHANGED="$(git diff --name-only origin/develop...HEAD)"
[ -n "$CHANGED" ] || fail "agent made no changes"

if printf '%s\n' "$CHANGED" | grep -Eq '^(\.github/|\.husky/|scripts/agent/|CLAUDE\.md$|AGENTS\.md$|CODEOWNERS$)|(^|/)\.env($|\.(local|production|development|test)$)'; then
  fail "agent touched a protected path (.github, .husky, scripts/agent, AGENTS.md, CLAUDE.md or .env)"
fi

LINES="$(git diff --numstat origin/develop...HEAD -- . ':(exclude,glob)**/package-lock.json' | awk '{a+=$1+$2} END{print a+0}')"
[ "$LINES" -le "$MAX_DIFF_LINES" ] || fail "diff is $LINES lines (limit $MAX_DIFF_LINES); issue should be split"

if git diff -U0 origin/develop...HEAD -- '*.test.js' '*.test.jsx' | grep -Eq '^\+.*((it|test|describe)\.(only|skip)\(|(^|[^A-Za-z])xit\(|(^|[^A-Za-z])xdescribe\()'; then
  fail "tests were skipped or focused with .only/.skip"
fi
if git diff -U0 origin/develop...HEAD | grep -Eq '^\+.*(mongodb(\+srv)?://[^ "'"'"']+:[^ @"'"'"']+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16})'; then
  fail "possible secret found in the diff"
fi
git log origin/develop..HEAD --format=%B | grep -qi "refs: $ID" || echo "warning: no commit has 'Refs: $ID'" >&2

if printf '%s\n' "$CHANGED" | grep -q '^server/'; then
  (cd server && npm run lint && npm test) >>"$LOG" 2>&1 || fail "server lint or tests failed"
fi
if printf '%s\n' "$CHANGED" | grep -q '^client/'; then
  (cd client && npm run lint && npm test && npm run build) >>"$LOG" 2>&1 || fail "client lint, tests or build failed"
fi

# ---------- push and PR ----------
[ -s "$PR_BODY" ] || printf '## Summary\nImplements %s.\n\nCloses #%s\n' "$ID" "$N" >"$PR_BODY"
grep -q "Closes #$N" "$PR_BODY" || printf '\n\nCloses #%s\n' "$N" >>"$PR_BODY"
printf '\n---\nAgent-authored PR. A human must review every line before merging.\n' >>"$PR_BODY"

git push -u origin "$BRANCH" >>"$LOG" 2>&1 || fail "git push failed"
PR_URL="$(gh pr create --base develop --head "$BRANCH" --title "$TITLE" --body-file "$PR_BODY")" || fail "gh pr create failed"
gh pr edit "$PR_URL" --add-label agent-authored --add-label needs-human-review >/dev/null 2>&1 || true

git checkout develop >/dev/null 2>&1
echo "DONE  #$N  $PR_URL"
