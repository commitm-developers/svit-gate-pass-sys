<p align="center">
  <img src="client/src/assets/brand/logo-full.png" alt="SGPS - SVIT Gate Pass System" width="480" />
</p>

# SVIT Gate Pass System

Digital gate pass with QR for hostel students. MERN stack. See `docs/` for the PRD and `CONTRIBUTING.md` for how we work.

## Quick start

Requirements: Node.js 20+, a MongoDB Atlas (or local) connection string.

```bash
git clone <repo-url>
cd svit-gate-pass-sys
npm install                 # root tools: husky, prettier, lint-staged
npm run install:all         # server and client dependencies

cp server/.env.example server/.env    # fill in values
cp client/.env.example client/.env

npm run dev:server          # http://localhost:5000
npm run dev:client          # http://localhost:5173
```

## Useful commands (run from the repo root)

| Command          | What it does                   |
| ---------------- | ------------------------------ |
| `npm run lint`   | ESLint on server and client    |
| `npm test`       | Vitest on server and client    |
| `npm run build`  | Production build of the client |
| `npm run format` | Prettier on the whole repo     |

## Working on an issue

1. Pick an issue assigned to you on the project board.
2. `git checkout develop && git pull`, then `git checkout -b feature/<ISSUE-ID>-short-name`.
3. Commit using Conventional Commits, open a PR into `develop`, request a review.

## Database setup

Every developer uses **their own** database. Never share or commit a real connection string.

**Option A: MongoDB Atlas (free)**

1. Create a free cluster at https://cloud.mongodb.com.
2. Database Access: add a database user with a password (use a simple password, or URL-encode special characters).
3. Network Access: add your current IP (or `0.0.0.0/0` for development only).
4. Connect, Drivers: copy the connection string and put your database name after the host:

Full rules: [CONTRIBUTING.md](CONTRIBUTING.md).
