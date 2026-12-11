#!/usr/bin/env bash
# Run once: bash scripts/agent/create-agent-labels.sh
set -e
mk() { gh label create "$1" --color "$2" --description "$3" --force; }
mk in-progress        1D76DB "Someone (human or agent) is working on this"
mk agent-authored     5319E7 "PR written by an AI agent"
mk needs-human-review FBCA04 "A human must read this PR line by line"
mk agent-failed       B60205 "Agent run failed; needs a human look"
mk agent-skip         CFD3D7 "Agents must not pick this issue"
echo "Agent labels created."
