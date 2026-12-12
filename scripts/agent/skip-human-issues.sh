#!/usr/bin/env bash
# Marks issues that need a human (deploy, UAT, security audit, docs with screenshots, device tests) with agent-skip.
# Edit the list if your backlog differs. Safe to run again.
set -e
for id in QA-03 QA-05 QA-06 QA-07 SETUP-06 SETUP-08; do
  nums="$(gh issue list --state open --search "[$id] in:title" --json number,title \
          --jq ".[] | select(.title | startswith(\"[$id]\")) | .number")"
  for n in $nums; do
    gh issue edit "$n" --add-label agent-skip >/dev/null && echo "agent-skip -> #$n [$id]"
  done
done
echo "Done."
