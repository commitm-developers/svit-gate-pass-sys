<!-- Keep in sync with AGENTS.md (identical by design). -->

# Rules for AI agents in this repo

Project: SVIT Gate Pass System (MERN). Sources of truth: the GitHub issue (incl. its PRD requirement IDs), `CONTRIBUTING.md`, and the PRD document from the Lead (not tracked in this repo — ask for it if you need passages).

## Hard rules (never)

- Never push, never open or merge a PR, never approve, never use "bypass rules". The runner script does push and PR.
- Never use `--no-verify`, never force push, never touch `main` or `develop` directly.
- Never read, print or commit `.env` files or any secret. Never put real secrets in tests.
- Never edit `.github/`, `.husky/`, `scripts/agent/`, `AGENTS.md`, `CLAUDE.md`, CODEOWNERS.
- Never add a dependency the issue does not need. If you add one, say so in the PR body.
- Never edit outside the issue scope. Write unrelated problems in the PR body instead of fixing them.
- Never skip, delete or weaken a test to make it pass. No `.only`, no `.skip`.
- Never take `role`, `studentId`, or `status` from `req.body`. Use the token and the pass state machine.

## Always

- Work on the branch you are given. Small commits, Conventional Commits, last line `Refs: <ISSUE-ID>`.
- Style: double quotes, semicolons, Prettier. ESLint must pass.
- Backend: modules under `server/src/modules/<name>/`; business logic only in `*.service.js`; Zod validation;
  routes under `/api/v1`; success `{ success: true, data }`; error `{ success: false, error: { code, message, details? } }`.
- Frontend: features under `client/src/features/`, reusable UI under `components/ui/`; mobile first (360px);
  loading, empty and error states; no tokens in localStorage.
- Tests for every new rule. Run lint, tests and build before you finish.
- If the issue is unclear or conflicts with the PRD, stop and report `STATUS: BLOCKED: <reason>`.
