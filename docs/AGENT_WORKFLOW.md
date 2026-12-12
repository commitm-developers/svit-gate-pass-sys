# Working with AI agents (team rules)

Everyone on the team may use an agent. These rules keep us from stepping on each other.

## 1. One issue, one owner

- **Claim before you start:** assign the issue to yourself on GitHub (the runner script does this for you).
- Never work on an issue that is assigned to someone else, has an open PR, or has a branch on `origin`.
- Branch name: `feature/<issue-id>-short-name` (lowercase id). PR title: `[ISSUE-ID] title`. PR base: **`develop`**.
- Put `Closes #<number>` in the PR so the issue closes on merge.

## 2. See the real state first

```bash
node scripts/agent/status.mjs                 # all issues
node scripts/agent/status.mjs --epic E1-auth  # one feature
```

`MERGED` means the PR is in develop but the issue is still open: close it. `CHECK!` means a PR went somewhere other than develop.

## 3. Running the agent

```bash
cp scripts/agent/agent.env.example scripts/agent/agent.env     # once, then edit
DRY_RUN=1 EPIC=E1-auth bash scripts/agent/agent-loop.sh        # see which issue would be picked
EPIC=E1-auth bash scripts/agent/agent-loop.sh 1                # do one issue
```

The script picks the issue, claims it, creates the branch, runs the agent, then checks lint, tests, build, protected
paths, diff size, skipped tests and secrets before it pushes and opens the PR. The agent itself never pushes.

- Issues labelled `security-review` (login, RBAC, QR, scan) are skipped by default. With `INCLUDE_SECURITY=1` the agent gets
  extra security rules (`prompt-security.md`), the PR gets the `security-review` label, and the **Tech Lead must review it**.
- Issues that need a human (deploy, UAT, security audit, user guides) get `agent-skip`: `bash scripts/agent/skip-human-issues.sh`.
- `WAIT_FOR_MERGE=1` makes the loop wait after each PR until a human merges it, then pick the next issue. Nothing is
  merged by the script. `touch .agent/STOP` stops the loop cleanly.
- The loop stops by itself when you have `MAX_OPEN_PRS` PRs waiting for review (default 2) or when the next issue
  depends on a PR that is not merged yet. That is intended: review and merge, then run again.

## 4. Reviewing agent PRs (the human part)

Agent PRs carry the labels `agent-authored` and `needs-human-review`. Nobody merges one without a human reading the diff.

- Review someone else's agent PR, not your own, when possible.
- Read: acceptance criteria mapped to code, tests that really test behaviour (not just "runs"), "Reviewer: look here first".
- Check for: role or id taken from the request body, missing role check, secrets or tokens in logs, extra features,
  new dependencies, weakened tests, changes outside the issue.
- Merge type: feature PR into develop = squash. `develop` into `main` and sync PRs = **merge commit**. Never bypass rules.

## 5. When a run fails

The issue gets label `agent-failed`, is unassigned, and a comment explains why. The log is in `.agent/logs/` on that machine.
Fix the cause (or do it by hand), then remove `agent-failed` so it can be picked again.

## 6. Stale claims

An issue assigned for 3 days without commits or a PR: the owner is asked in the issue; if no answer, the Lead unassigns it.

## 7. Labels

`in-progress`, `agent-authored`, `needs-human-review`, `agent-failed`, `agent-skip` (agents must not pick it),
plus the existing `blocked`, `needs-decision`, `security-review`, `P0`, `P1`, `E0-setup` ... `E6-qa`.
