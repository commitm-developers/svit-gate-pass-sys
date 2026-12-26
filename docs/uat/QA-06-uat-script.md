# QA-06 User Acceptance Testing (UAT) Script

- **Issue:** #57 (`QA-06` — UAT with hostel office and security; bug-fix sprint)
- **PRD Reference:** Success Metrics (§1.4), End-to-End Workflow (§6), Non-Functional Requirements (§10), Design System (`docs/DESIGN.md`)
- **Branch:** `chore/qa-06-uat-script`
- **Status:** Draft ready for staging execution (pending `QA-05` staging HTTPS deployment and merge of `QA-03` & `QA-04`)

## 1. Prerequisites & Staging Readiness

Confirm all prerequisites are checked before inviting Hostel Rector and security staff:

- [ ] **#53 (`QA-02`):** Playwright E2E flow passing in CI (`client/e2e/flow.spec.js`)
- [ ] **#54 (`QA-03`):** Security review hardening merged to `develop` (0 Critical/High advisories or findings open)
- [ ] **#55 (`QA-04`):** Demo seed script merged to `develop`
- [ ] **#56 (`QA-05`):** Staging SPA and API live over **HTTPS** (required for mobile camera capture and QR scanning)
- [ ] `GET /api/v1/health` returns `200` with `{ "status": "ok", "database": "connected" }`
- [ ] Demo data seeded on staging (`npm --prefix server run seed:demo`), and re-run once to confirm idempotency (`created: 0`)
- [ ] Test password for demo accounts shared out-of-band (never commit real passwords or tokens here)

### Staging Environment Details (fill before session)

| Field              | Value                              |
| ------------------ | ---------------------------------- |
| Staging Web URL    | `https://<staging-web-url>`        |
| Staging API URL    | `https://<staging-api-url>/api/v1` |
| Commit / Build SHA |                                    |
| UAT Date (IST)     |                                    |
| Facilitator        |                                    |

### Demo Accounts (from `server/seeds/seedDemo.js`)

| Role      | Email                                                | Purpose in UAT                                                                    |
| --------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| Admin     | `demo.admin@svit.edu.in` (or existing staging admin) | Dashboard, student verification, security management, CSV export                  |
| Security  | `demo.security@svit.edu.in`                          | Mobile QR scanner, exit/entry confirmations, manual search, currently-out         |
| Student 1 | `demo.student1@svit.edu.in`                          | Active `GENERATED` pass (`GP-DEMO-0001`) + historical `RETURNED` (`GP-DEMO-0007`) |
| Student 2 | `demo.student2@svit.edu.in`                          | Active `OUT` pass (`GP-DEMO-0002`)                                                |
| Student 3 | `demo.student3@svit.edu.in`                          | `OVERDUE` pass (`GP-DEMO-0003`)                                                   |
| Student 4 | `demo.student4@svit.edu.in`                          | Historical late `RETURNED` pass (`GP-DEMO-0004`)                                  |
| Student 5 | `demo.student5@svit.edu.in`                          | `EXPIRED` pass (`GP-DEMO-0005`)                                                   |
| Student 6 | `demo.student6@svit.edu.in`                          | `CANCELLED` pass (`GP-DEMO-0006`)                                                 |

---

## 2. Device & Browser Test Matrix

Record every device used during UAT:

| Role               | Device / OS               | Browser & Version | Network (Wi-Fi / 4G / 5G) | Result              |
| ------------------ | ------------------------- | ----------------- | ------------------------- | ------------------- |
| Security (primary) | Android phone (mid-range) | Chrome            | Gate mobile data / Wi-Fi  | [ ] Pass / [ ] Fail |
| Student (primary)  | Android / iOS phone       | Chrome / Safari   | Mobile data / Wi-Fi       | [ ] Pass / [ ] Fail |
| Admin / Rector     | Laptop / Desktop          | Chrome / Edge     | Campus Wi-Fi              | [ ] Pass / [ ] Fail |

---

## 3. UAT Test Cases

Mark each case **Pass** or **Fail**. For every failure, open a GitHub issue using `.github/ISSUE_TEMPLATE/bug.yml` and record the issue number in the last column.

### 3.1 Student Flow (Mobile Browser + Desktop)

| ID     | Route                                 | Scenario & Steps                                                                                               | Expected Result                                                                                                                         | Status            | Issue # |
| ------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------- |
| STU-01 | `/register`                           | Register a fresh student account with valid name, username, email, password.                                   | Account created; duplicate email/username rejected with clear inline message.                                                           | [ ] Pass [ ] Fail |         |
| STU-02 | `/login`                              | Log in with username and again with email + password; attempt wrong password.                                  | Valid login redirects to `/student`; invalid password shows uniform error without exposing account existence.                           | [ ] Pass [ ] Fail |         |
| STU-03 | `/student/profile`                    | Complete multi-step profile fields; try creating a pass before completion.                                     | Incomplete profile blocks pass creation with clear prompt; progress indicator reaches complete once saved.                              | [ ] Pass [ ] Fail |         |
| STU-04 | `/student/profile`                    | Capture live photo using browser camera; test retake and denied-permission message.                            | Camera opens without gallery option; captured photo saves and displays via signed URL.                                                  | [ ] Pass [ ] Fail |         |
| STU-05 | `/student/profile`                    | Upload valid PDF/JPG/PNG hostel certificate (≤ 5 MB), then try invalid type and > 5 MB file.                   | Valid certificate previews cleanly; spoofed/invalid type returns `INVALID_FILE_TYPE`; oversize returns `FILE_TOO_LARGE`.                | [ ] Pass [ ] Fail |         |
| STU-06 | `/student/passes/new`                 | Submit pass with past out-time, then in-time ≤ out-time, then valid future times.                              | Invalid times blocked inline; valid pass creates `GENERATED` pass with `GP-YYMM-####` number, student photo, and QR code.               | [ ] Pass [ ] Fail |         |
| STU-07 | `/student/passes/new`                 | Attempt creating a second pass while an active pass (`GENERATED`/`OUT`/`OVERDUE`) exists.                      | Blocked with `409 ACTIVE_PASS_EXISTS` and clear user message.                                                                           | [ ] Pass [ ] Fail |         |
| STU-08 | `/student/passes/new`                 | Click **Download pass** on a newly created pass.                                                               | Downloads PNG named `<passNumber>.png` containing photo/initials, room, details, and readable QR code.                                  | [ ] Pass [ ] Fail |         |
| STU-09 | `/student/passes`                     | As Student 1, filter history by status and date range; paginate if needed.                                     | Shows only own passes; status/date filters return matching rows (`GP-DEMO-0001`, `GP-DEMO-0007`).                                       | [ ] Pass [ ] Fail |         |
| STU-10 | `/student/passes`                     | Click **View pass** on `GENERATED`, `OUT`, `RETURNED`, `EXPIRED`, and `CANCELLED` passes.                      | Pass slip modal displays student/pass details in IST, active or greyed historical QR, or fallback message if no original QR was stored. | [ ] Pass [ ] Fail |         |
| STU-11 | `/student/passes`                     | Cancel a `GENERATED` pass via **Cancel pass** → confirm dialog (and verify dismissing dialog does not cancel). | Pass moves to `CANCELLED`; **Cancel pass** disappears on non-`GENERATED` passes.                                                        | [ ] Pass [ ] Fail |         |
| STU-12 | `/student`                            | Review summary cards, current pass tracker, weekly/monthly charts, and outing timeline.                        | Counts and timeline match student's actual passes; loading/empty/error states render cleanly.                                           | [ ] Pass [ ] Fail |         |
| STU-13 | `/forgot-password`, `/reset-password` | Request password reset link and complete reset; try old password.                                              | Generic message shown regardless of email existence; old password/sessions stop working after reset.                                    | [ ] Pass [ ] Fail |         |

### 3.2 Security Guard Flow (Mobile Phone over HTTPS)

| ID     | Route                  | Scenario & Steps                                                                                           | Expected Result                                                                                                                   | Status            | Issue # |
| ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------- |
| SEC-01 | `/login` → `/security` | Log in as `demo.security@svit.edu.in`.                                                                     | Lands on Security dashboard with prominent **Scan QR** button and live counts.                                                    | [ ] Pass [ ] Fail |         |
| SEC-02 | `/security/scanner`    | Open camera scanner on Android phone under gate lighting; scan Student 1's active QR (`GP-DEMO-0001`).     | Verification card displays student live photo, name, PRN/ID, room, destination, reason, times, and **Done** button (≥ 56px tall). | [ ] Pass [ ] Fail |         |
| SEC-03 | `/security/scanner`    | Visually verify face/photo and tap **Done** to confirm exit.                                               | Status becomes `OUT`, `actualOutAt` and confirming guard recorded, progress bar advances, completes in **< 10s**.                 | [ ] Pass [ ] Fail |         |
| SEC-04 | `/security/scanner`    | Re-attempt exit scan immediately for the same `OUT` pass; then test double-tap.                            | Second exit confirmation rejected cleanly; no duplicate exit recorded.                                                            | [ ] Pass [ ] Fail |         |
| SEC-05 | `/security/scanner`    | Scan the `OUT` pass upon student's return and tap **Student In**.                                          | Status becomes `RETURNED`, `actualInAt` recorded, late flag computed accurately (`isLate: true` when past grace).                 | [ ] Pass [ ] Fail |         |
| SEC-06 | `/security/scanner`    | Scan terminal/invalid codes: `RETURNED`, `EXPIRED`, `CANCELLED`, future (`nbf`), and tampered QR.          | Clear distinct error states for `PASS_ALREADY_USED`, `PASS_EXPIRED`, `PASS_CANCELLED`, `QR_NOT_YET_VALID`, `QR_INVALID`.          | [ ] Pass [ ] Fail |         |
| SEC-07 | `/security/scanner`    | Use manual search fallback with exact pass number (`GP-DEMO-0002`) and student username (`demo_student2`). | Verification card loads correctly and supports **Student In** without camera.                                                     | [ ] Pass [ ] Fail |         |
| SEC-08 | `/security`            | Inspect **Currently Out** table (`OUT` + `OVERDUE`).                                                       | `GP-DEMO-0003` (`OVERDUE`) appears first and highlighted; refreshes every ~30s without manual reload.                             | [ ] Pass [ ] Fail |         |
| SEC-09 | `/security/profile`    | View/update security phone and upload ID card photo.                                                       | Updates persist and photo loads via fresh signed URL.                                                                             | [ ] Pass [ ] Fail |         |

### 3.3 Admin / Hostel Rector Flow (Desktop)

| ID     | Route                   | Scenario & Steps                                                                                     | Expected Result                                                                                               | Status            | Issue # |
| ------ | ----------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- | ------- |
| ADM-01 | `/login` → `/admin`     | Log in as `demo.admin@svit.edu.in` (or staging admin).                                               | Lands on Admin dashboard showing strength, present, out, today/week/month/year counts, and trend charts.      | [ ] Pass [ ] Fail |         |
| ADM-02 | `/admin`                | Observe headcount right after Security executes SEC-03 (exit) and SEC-05 (entry).                    | Currently-out table and headline counts match within **1 minute**.                                            | [ ] Pass [ ] Fail |         |
| ADM-03 | `/admin/students`       | Search students by name, username, room, or PRN; open profile modal.                                 | Correct student list returned; live photo and hostel certificate open via short-lived signed URLs.            | [ ] Pass [ ] Fail |         |
| ADM-04 | `/admin/students`       | Reject a test student profile without remarks (should block), then reject with remarks, then verify. | Validation requires remarks on reject; verification status persists immediately.                              | [ ] Pass [ ] Fail |         |
| ADM-05 | `/admin/security-staff` | Create a new test security account, inspect profile, reset password, and deactivate.                 | New account can log in until deactivated; deactivation revokes active session immediately.                    | [ ] Pass [ ] Fail |         |
| ADM-06 | `/admin`                | Export passes CSV with date and status filters (including a pass whose purpose starts with `=`).     | CSV downloads with matching rows only; leading formula characters (`=`, `+`, `-`, `@`) are prefixed with `'`. | [ ] Pass [ ] Fail |         |
| ADM-07 | `/admin/profile`        | Update admin phone and designation.                                                                  | Changes persist and reflect on reload.                                                                        | [ ] Pass [ ] Fail |         |

### 3.4 Cross-Cutting Security, RBAC & Mobile Usability

| ID          | Scenario & Steps                                                                                                     | Expected Result                                                                                                    | Status            | Issue # |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- | ------- |
| SEC-RBAC-01 | As Student, visit `/security`, `/security/scanner`, `/admin`, `/admin/students` and call verify/admin APIs directly. | Frontend redirects/denies access; backend returns `403 FORBIDDEN`.                                                 | [ ] Pass [ ] Fail |         |
| SEC-RBAC-02 | As Student 1, request `GET /api/v1/gate-passes/<student2-pass-id>` and `POST .../cancel`.                            | Backend returns `404 NOT_FOUND` (no cross-student leakage).                                                        | [ ] Pass [ ] Fail |         |
| SEC-RBAC-03 | Log out and replay previous session cookie against `GET /api/v1/auth/me`.                                            | Backend returns `401 UNAUTHORIZED` (session revoked via `tokenVersion`).                                           | [ ] Pass [ ] Fail |         |
| SEC-RATE-01 | Trigger rapid repeated requests to `/api/v1/auth/login` or `/api/v1/gate-passes/verify`.                             | Rate limiter responds with `429 RATE_LIMITED` and `Retry-After` header.                                            | [ ] Pass [ ] Fail |         |
| UX-MOB-01   | Check Student pass form, History, View Pass modal, and Security scanner at `360px` width.                            | Zero horizontal overflow, readable ≥ 13px text, bottom nav ≤ 5 items with safe-area padding, touch targets ≥ 44px. | [ ] Pass [ ] Fail |         |
| UX-AUDIT-01 | Confirm `ScanLog` records every successful and rejected scan attempt with guard, action, result, and timestamp.      | Append-only audit trail matches UAT scan sequence with no raw QR token text logged.                                | [ ] Pass [ ] Fail |         |

---

## 4. PRD §1.4 Success Metrics Scorecard

| Metric                                       | MVP Target                                | Measured UAT Value | Met?           |
| -------------------------------------------- | ----------------------------------------- | ------------------ | -------------- |
| Gate passes issued digitally in pilot hostel | 100% after go-live week                   | _(post-pilot)_     | [ ] Pending    |
| Time from QR scan to "Done" confirmation     | `< 10 seconds` per student                |                    | [ ] Yes [ ] No |
| QR verification response time (server)       | `< 2 seconds` on normal mobile connection |                    | [ ] Yes [ ] No |
| Passes with both exit and entry recorded     | `≥ 95%`                                   |                    | [ ] Yes [ ] No |
| Admin headcount accuracy                     | Accurate within `1 minute` of last scan   |                    | [ ] Yes [ ] No |
| Critical bugs open at release                | `0`                                       |                    | [ ] Yes [ ] No |

---

## 5. Logging Feedback & Bug Triage

Follow [CONTRIBUTING.md](../CONTRIBUTING.md) §14 and `.github/ISSUE_TEMPLATE/bug.yml` for every defect found:

1. Open a separate GitHub issue with the `bug` label.
2. Include: **What happened / expected**, **Steps to reproduce**, **Role**, **Device & browser**, **Pass number or user ID**, and **Severity** (`Critical`, `High`, `Medium`, `Low`).
3. **Never** paste passwords, JWT cookies, QR token contents, or real student PII in public issues.
4. Triage rule:
   - **Critical / High:** Must be fixed on `fix/<issue-id>-short-name` branches with failing-before/passing-after regression tests, merged to `develop`, redeployed to staging, and retested before sign-off.
   - **Medium / Low & Phase 2 requests** (e.g., warden approval, parent SMS/WhatsApp per PRD §4.2): Track in backlog issues without blocking pilot release.

### Logged UAT Issues Summary

| Issue # | Severity | Area | Short Description | Retest Status         |
| ------- | -------- | ---- | ----------------- | --------------------- |
|         |          |      |                   | [ ] Open [ ] Verified |

---

## 6. Stakeholder Sign-Off

| Role          | Name | Decision                                             | Date (IST) | Reference / Comment |
| ------------- | ---- | ---------------------------------------------------- | ---------- | ------------------- |
| Hostel Rector |      | [ ] Approved [ ] Approved w/ minor items [ ] Blocked |            |                     |
| Security Head |      | [ ] Approved [ ] Approved w/ minor items [ ] Blocked |            |                     |
| Tech Lead     |      | [ ] Ready for pilot [ ] Blocked                      |            |                     |
