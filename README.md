<p align="center">
  <img src="client/src/assets/brand/SGPS-logo.svg" alt="SGPS - SVIT Gate Pass System" width="480" />
</p>

# SVIT Gate Pass System (SGPS)

Digital gate pass and campus movement tracking system for hostel students, security staff, and administrators at SVIT. Built on the MERN stack with signed QR codes, role-based access control (RBAC), automated pass expiry/overdue tracking, and real-time movement dashboards.

## Key Features

### Students

- **Registration & Auth**: Account registration, login, and password reset (`console` or `resend` email provider).
- **Profile & Verification**: Complete hostel profile details, live camera photo capture, and hostel certificate upload via Cloudinary.
- **Digital Gate Passes**: Create gate passes with destination, reason, and expected departure/return times (enforces one active pass at a time).
- **Signed QR & Download**: HMAC/JWT-signed QR pass generation, status progress tracker, downloadable pass card, pass history, and pass cancellation.
- **Student Dashboard**: Personal movement stats, active pass tracker, and timeline charts.

### Security Staff

- **QR Scanner & Manual Lookup**: Camera-based QR scanning (`html5-qrcode`) plus manual pass-number/student search fallback.
- **Exit & Entry Verification**: Two-step verification card showing student live photo, room/hostel details, and pass validity window before confirming exit (`OUT`) or entry (`RETURNED`).
- **Live Out-Now Monitoring**: View currently out and overdue students sorted by urgency.
- **Staff Profile**: Manage security staff profile details and ID card photo.

### Administrators

- **Admin Dashboard**: Campus-wide summary (total strength, present/out/overdue counts, period trends) and live out-now table.
- **Student Management**: Search/filter students, inspect full profiles and certificates, and verify student profiles.
- **Security Staff Management**: Create security accounts, inspect staff details, and reset security passwords.
- **CSV Export**: Streaming CSV export of gate passes with date and status filters.

## Gate Pass Lifecycle

Pass transitions are enforced by a strict server-side state machine (`server/src/constants/passStatus.js` and `passStateMachine.service.js`):

```
GENERATED ──(exit scan)──▶ OUT ──(entry scan)──▶ RETURNED
    │                       │
    ├─(cancel)─▶ CANCELLED  └─(grace elapsed)─▶ OVERDUE ──(late entry)─▶ RETURNED
    └─(unused)─▶ EXPIRED
```

- **Active statuses** (one active pass per student): `GENERATED`, `OUT`, `OVERDUE`
- **Terminal statuses**: `RETURNED`, `EXPIRED`, `CANCELLED`
- **Background cron** (`server/src/jobs/passExpiry.job.js`): Automatically expires unused `GENERATED` passes and flags `OUT` passes as `OVERDUE` after `PASS_OVERDUE_GRACE_MS`.

## Tech Stack

| Layer    | Technologies                                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite 8, Tailwind CSS v4, React Router v7, TanStack Query v5, Axios, Recharts, `html5-qrcode`, `qrcode`, Lucide Icons, Sonner |
| Backend  | Node.js (22+), Express 5, Mongoose 9 (MongoDB), Zod, JWT (`jsonwebtoken`), `bcrypt`, Helmet, CORS, Pino, Multer, Cloudinary            |
| Testing  | Vitest, Supertest, `mongodb-memory-server`, Testing Library, jsdom, Playwright (E2E)                                                   |
| Tooling  | ESLint 9, Prettier 3, Husky, lint-staged                                                                                               |

## Project Structure

```text
svit-gate-pass-sys/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── app/                # App shell, providers, lazy-loaded router
│   │   ├── assets/brand/       # SGPS logos and branding assets
│   │   ├── components/         # Layout, common states, reusable UI kit
│   │   ├── constants/          # Roles, pass statuses, route paths
│   │   ├── features/           # Feature modules (auth, profile, gatepass, scanner, dashboard, admin)
│   │   ├── pages/              # Public, student, security, and admin pages
│   │   ├── routes/             # ProtectedRoute & RoleRoute guards
│   │   └── services/           # Configured Axios client
│   └── tests/                  # Vitest + Testing Library component/hook tests
├── server/                     # Express + MongoDB REST API
│   ├── seeds/                  # Admin seed script (seedAdmin.js)
│   ├── src/
│   │   ├── config/             # Env validation, MongoDB, CORS, Cloudinary
│   │   ├── constants/          # Error codes, roles, pass statuses
│   │   ├── jobs/               # Pass expiry/overdue background job
│   │   ├── middleware/         # Auth, RBAC, Zod validation, Multer upload, error handling
│   │   ├── modules/            # health, auth, students, staff-profile, gate-passes, dashboard, admin
│   │   ├── services/           # Email & Cloudinary upload services
│   │   └── utils/              # AppError, Pino logger, sequential pass number generator
│   └── tests/                  # Unit & integration tests (Vitest + Supertest + mongodb-memory-server)
├── docs/                       # PRD, CONTRIBUTING.md, workflow & spike docs
└── package.json                # Root workspace scripts & formatting/git hooks
```

## Quick Start

### Prerequisites

- **Node.js** `>= 22`
- **MongoDB** (local instance or MongoDB Atlas cluster)
- **Cloudinary** account (for student live photos, hostel certificates, and staff ID photos)

### 1. Install Dependencies

```bash
git clone <repo-url>
cd svit-gate-pass-sys
npm install                 # Root tooling (Husky, Prettier, lint-staged)
npm run install:all         # Server and client dependencies
```

### 2. Configure Environment Variables

Copy the example files and fill in your values (never commit `.env` files):

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Key `server/.env` variables (see [server/.env.example](server/.env.example) for the full list):

- `MONGODB_URI` — MongoDB connection string (include the database name, e.g., `mongodb://127.0.0.1:27017/svit-gate-pass`).
- `JWT_SECRET` & `QR_SECRET` — Distinct secrets of at least 32 characters (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
- `CLIENT_URL` — Comma-separated allowed browser origins (default `http://localhost:5173`).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Cloudinary credentials for media uploads.
- `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` — Initial admin credentials for `npm --prefix server run seed`.
- `EMAIL_PROVIDER` — `console` (logs reset links locally) or `resend` (requires `RESEND_API_KEY` and `EMAIL_FROM`).

Key `client/.env` variable (see [client/.env.example](client/.env.example)):

- `VITE_API_URL` — Backend API base URL (default `http://localhost:5000/api/v1`).

### 3. Seed Initial Admin or Demo Data (Optional)

```bash
npm --prefix server run seed
npm --prefix server run seed:demo   # local/UAT only; refuses NODE_ENV=production
```

`seed:demo` creates a demo admin (reuses an existing admin if present), a security guard (`demo_security`), 6 complete verified students (`demo_student1`–`demo_student6`), and 7 passes spanning all 6 statuses (`GP-DEMO-0001`–`GP-DEMO-0007`). It is idempotent and supports an optional `DEMO_PASSWORD` environment override.

### 4. Run in Development

Start the backend and frontend in separate terminals:

```bash
npm run dev:server          # API server at http://localhost:5000
npm run dev:client          # Vite dev server at http://localhost:5173
```

## Available Commands

Run from the repository root:

| Command               | Description                                 |
| --------------------- | ------------------------------------------- |
| `npm run install:all` | Install dependencies in `server` & `client` |
| `npm run dev:server`  | Start Express API with `nodemon`            |
| `npm run dev:client`  | Start Vite React dev server                 |
| `npm run lint`        | Run ESLint on both `server` and `client`    |
| `npm test`            | Run Vitest suites in `server` & `client`    |
| `npm run build`       | Build the production React bundle           |
| `npm run format`      | Format repository files with Prettier       |

Additional package-specific scripts:

- `npm --prefix server run start` — Run the production API server (`node src/server.js`)
- `npm --prefix server run seed` — Seed the initial admin account
- `npm --prefix server run seed:demo` — Seed idempotent demo users, staff, and passes in all statuses (non-production only)
- `npm --prefix client run test:e2e` — Run Playwright end-to-end tests

## API Overview

All backend routes are mounted under `/api/v1`:

| Prefix                  | Purpose                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `/api/v1/health`        | Service health check                                                                         |
| `/api/v1/auth`          | Register, login, logout, current user (`/me`), password reset                                |
| `/api/v1/profile`       | Student profile details, live photo, and hostel certificate                                  |
| `/api/v1/staff-profile` | Security staff profile details and ID card photo                                             |
| `/api/v1/gate-passes`   | Pass creation, listing, detail, cancel, QR verify, exit/entry scan, scan logs, manual search |
| `/api/v1/dashboard`     | Student stats, admin/security summary, currently-out list, CSV export                        |
| `/api/v1/admin`         | Security account management, student directory, profile verification                         |

## Documentation

- [Product Requirements Document (PRD)](docs/PRD.md)
- [Contributing Guide](docs/CONTRIBUTING.md)
- [Agent Workflow](docs/AGENT_WORKFLOW.md)
