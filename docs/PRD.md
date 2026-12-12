# SVIT Gate Pass System: PRD (markdown copy for agents)

> **Conventions decided while building. These override anything below that disagrees.**
>
> - API base path `/api/v1`. Pass routes use `/gate-passes` (kebab-case).
> - Success: `{ "success": true, "data": ... }`. Error: `{ "success": false, "error": { "code", "message", "details?" } }`.
> - Auth: JWT in an httpOnly cookie (`withCredentials` on the client). No token in localStorage.
> - No approval step in MVP. Pass statuses are exactly: GENERATED, OUT, OVERDUE, RETURNED, EXPIRED, CANCELLED.
> - Students are created by self-register (role always `student`, never taken from the request body).
>   Admin comes from the seed script. Security accounts are created by an Admin.
> - Backend is organised in `server/src/modules/<name>/`. Tests use Vitest (server and client).
> - The original docx is `SVIT_Gate_Pass_System_PRD.docx`; this file is a copy converted for tools.

**PRODUCT REQUIREMENTS DOCUMENT**

**SVIT Gate Pass System**

Digital gate pass and campus in/out tracking for hostel students

| **Field**      | **Detail**                                               |
| -------------- | -------------------------------------------------------- |
| Product        | SVIT Gate Pass System (Hostel)                           |
| Release        | MVP (v1.0)                                               |
| Stack          | MERN: MongoDB, Express, React, Node.js                   |
| Team           | 1 Tech Lead, 3 Frontend developers, 3 Backend developers |
| Document owner | Team Lead                                                |
| Version / Date | 0.1 Draft / 23 October 2026                              |
| Status         | Draft for team review                                    |

_This document explains what we are building, for whom, and why. Every GitHub issue should trace back to a requirement ID in this document (for example AUTH-2 or QR-6)._

1\. Overview

1.1 The problem

Today, a hostel student who wants to leave the campus needs a paper slip or a manual entry in a register. This causes four problems:

- **Slow and manual.** Students queue for slips, and the warden or rector spends time writing and signing.

- **Easy to forge or misuse.** Paper slips can be copied, reused or edited.

- **No live picture.** Nobody can quickly answer: how many students are outside right now, and who is late?

- **Poor records.** Registers are hard to search, so reporting for the principal or parents is slow.

1.2 The solution

A web application where a student creates a gate pass online and receives a pass with a **QR code**. At the gate, security scans the QR code on a phone, sees the student's verified details and photo, and confirms the exit. When the student returns, security confirms the entry and the QR code expires. Admins and security see live dashboards of who is inside and who is outside the campus.

1.3 Goals

- Replace paper gate passes with a secure digital pass for 100% of hostel exits in the pilot hostel.

- Give security a fast, reliable way to verify a student and record exit and entry.

- Give admins a live count of students inside and outside the campus, with history by day, week, month and year.

- Give students a clear view of their own passes, status and usage history.

- Build the MVP so that approval flows, parent alerts and reports can be added later without a rewrite.

1.4 Success metrics (proposed targets)

| **Metric**                                        | **Target for MVP**                            |
| ------------------------------------------------- | --------------------------------------------- |
| Gate passes issued digitally in pilot hostel      | 100% after go-live week                       |
| Time from scan to "Done" confirmation at the gate | Under 10 seconds per student                  |
| QR verification response time (server)            | Under 2 seconds on a normal mobile connection |
| Passes with an exit and entry both recorded       | At least 95%                                  |
| Admin can see correct in/out headcount            | Accurate within 1 minute of last scan         |
| Critical bugs open at release                     | 0                                             |

2\. Market Research: Similar Systems

Before writing requirements we reviewed existing hostel gate pass and outpass systems, open-source projects, a published academic paper, and visitor-management products. The table shows what each does and what we take from it.

| **System**                                                      | **What it does**                                                                                                                                                                       | **What we adopt**                                                                                                |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Digital Gatepass System (open source, GitHub)                   | PHP/MySQL web app. Students request passes and download a QR/barcode PDF. Security scans with a camera. Staff see analytics. Uses structured pass serial numbers.                      | Camera-based scanning, downloadable pass, structured pass number, role-based panels.                             |
| Hostel Manager (hackathon project)                              | Timestamped QR for going out and coming back, with a warden log of entries and exits. The team noted that a plain QR can be exploited by photographing it, so they made the QR expire. | Expiring QR, entry/exit log. We also add a **signed token, single-use rule and server-side checks** (section 8). |
| Commercial hostel outpass products                              | Approval workflow with warden, QR verification by guards, parent involvement, optional biometrics, attendance integration.                                                             | QR verification at the gate in MVP. Approval workflow and parent notification are **Phase 2**.                   |
| Academic paper: Smart and Secure Gate Pass System using QR Code | Warden approves or rejects a request, and the student receives an email with the QR code. Goal is less paper work and electronic records.                                              | Digital records and email delivery. Approval kept as an optional Phase 2 switch.                                 |
| QR access-pass products for residential sites                   | QR-based entry without cards, registration and reporting for later checks, and alarms when someone does not check out in time.                                                         | Overdue alerts and retrospective reports.                                                                        |
| Visitor-management products                                     | Photo capture, live "who is inside" dashboard, export of logs, host notifications.                                                                                                     | Live photo at registration, live headcount dashboard, CSV export (P1).                                           |

2.1 Gaps we fill

- **Verified live photo** captured by the camera (not a gallery upload) so the guard can match the face at the gate.

- **Full QR lifecycle**: one QR works for exit and for return, then expires. Many systems only handle exit.

- **Two dashboards** built for two audiences: students (self-tracking) and admin/security (campus-wide view).

- **Parent contact on file** from day one, which makes parent alerts a small step later.

2.2 Ideas deliberately moved out of MVP

Approval by warden, parent SMS/WhatsApp alerts, biometric check, pass types (day, night, weekend, emergency), blacklist and meal-count integration. All are listed in section 12 (Roadmap).

3\. Users and Roles

| **Role** | **Who**                               | **What they need**                                                                          |
| -------- | ------------------------------------- | ------------------------------------------------------------------------------------------- |
| Student  | Hostel resident of SVIT               | Register, complete profile, create a gate pass, show the QR, see history and charts.        |
| Security | Gate security staff                   | Scan QR, see student details and photo, confirm exit and entry, see who is currently out.   |
| Admin    | Principal, Hostel Rector (and warden) | See campus-wide dashboard, manage security accounts, verify student profiles, view reports. |

Student accounts are created by self-registration. Admin accounts are created by a seed script. Security accounts are created by an Admin. There is no public sign-up for staff.

4\. MVP Scope

4.1 In scope

- Student registration and login with username, email and password.

- Complete student profile with live photo, parent number and hostel certificate.

- Admin and security login, with a separate profile for security staff.

- Student gate pass form that generates a pass with a QR code.

- Security QR scanner with exit confirmation ("Done") and entry confirmation ("Student In").

- Progress status for each pass: Generated, Out of campus, Returned.

- Student dashboard and Admin/Security dashboard with counts and charts.

4.2 Out of scope for MVP

- Warden approval workflow (passes are issued automatically in MVP).

- SMS, WhatsApp or push notifications to students or parents.

- Native mobile apps (the web app must work well on mobile browsers).

- Biometric or RFID integration, payments, and invoices.

- Multi-college or multi-hostel tenancy.

> **Note on "invoice":** In the original brief the pass is described as an invoice-like document. For MVP we treat it as a **digital gate pass slip** with a QR code and a downloadable PDF. No billing is involved.

5\. Functional Requirements

Priority: **P0** = must have for MVP. **P1** = should have, build if time allows or right after MVP.

5.1 Authentication and accounts (AUTH)

| **ID** | **Requirement**                                                                                                                 | **Priority** |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| AUTH-1 | Student can register with full name, username, email, password and confirm password. Username and email must be unique.         | P0           |
| AUTH-2 | Student can log in with username or email plus password.                                                                        | P0           |
| AUTH-3 | Admin and Security log in from the same login page. After login, each role is sent to its own dashboard.                        | P0           |
| AUTH-4 | First Admin is created by a seed script. Admin can create, deactivate and reset Security accounts. No public sign-up for staff. | P0           |
| AUTH-5 | Passwords are hashed with bcrypt. Session uses JWT in an httpOnly cookie. Logout clears the session.                            | P0           |
| AUTH-6 | Role-based access control on every API route and every frontend page.                                                           | P0           |
| AUTH-7 | Forgot password and reset by email link.                                                                                        | P1           |
| AUTH-8 | Admin must verify a student profile (photo, hostel certificate) before that student can create a gate pass.                     | P1           |

5.2 Student profile (STU)

| **ID** | **Requirement**                                                                                                                                                                                    | **Priority** |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| STU-1  | Student completes a profile with: full name, username (read-only), own phone, parent phone, email, permanent address, live photo, hostel certificate.                                              | P0           |
| STU-2  | Live photo is captured with the device camera in the browser. Gallery upload is not allowed for this field. The capture time is stored.                                                            | P0           |
| STU-3  | Hostel certificate upload accepts PDF, JPG or PNG, up to 5 MB, with preview.                                                                                                                       | P0           |
| STU-4  | Student can edit profile fields. Changing photo or certificate resets verification status if AUTH-8 is on.                                                                                         | P1           |
| STU-5  | Profile completion indicator. Creating a gate pass is blocked until the profile is complete.                                                                                                       | P0           |
| STU-6  | Suggested extra fields: roll/enrollment number, department and year, hostel block, room number, parent name. (Room number is already needed by the gate pass form, so we store it on the profile.) | P0           |

5.3 Admin and Security profiles (STF)

| **ID** | **Requirement**                                                                       | **Priority** |
| ------ | ------------------------------------------------------------------------------------- | ------------ |
| STF-1  | Security profile has: name, phone, email, security ID number, security ID card photo. | P0           |
| STF-2  | Admin profile has: name, phone, email, designation (Principal or Hostel Rector).      | P0           |
| STF-3  | Admin can view the list of security staff and open their profile.                     | P0           |
| STF-4  | Admin can list and search students and open a student profile.                        | P0           |

5.4 Gate pass creation (GP)

| **ID** | **Requirement**                                                                                                                                                                                    | **Priority** |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| GP-1   | Gate pass form fields: full name, room number, phone number (all prefilled from profile), date and day (timestamp, auto), destination (where are you going), reason, outgoing time, incoming time. | P0           |
| GP-2   | Validation: outgoing time cannot be in the past; incoming time must be after outgoing time; maximum duration is configurable (default: same day).                                                  | P0           |
| GP-3   | A student can have only one active pass at a time (Generated or Out).                                                                                                                              | P0           |
| GP-4   | On submit, the system creates the pass with a unique pass number (format: GP-YYMM-0001) and a QR code, and shows a digital pass card with photo, details, QR and status.                           | P0           |
| GP-5   | Student can cancel a pass before it is scanned.                                                                                                                                                    | P0           |
| GP-6   | Student can see pass history with status and filters (date range, status).                                                                                                                         | P0           |
| GP-7   | Student can download the pass as PDF or image.                                                                                                                                                     | P1           |

5.5 QR code and gate verification (QR)

| **ID** | **Requirement**                                                                                                                                                                                      | **Priority** |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| QR-1   | QR encodes only a signed, opaque token. It carries no personal data. All details are fetched from the server after scanning.                                                                         | P0           |
| QR-2   | QR is valid from a few minutes before the outgoing time until a validity limit after it (configurable, default 30 minutes). If never scanned, the pass becomes Expired automatically.                | P0           |
| QR-3   | Security opens the scanner page, which uses the phone camera. After a scan, security sees a verification card: student photo, name, room, destination, reason, outgoing and incoming time.           | P0           |
| QR-4   | Security presses **Done (Confirm Exit)**. The pass status becomes Out of Campus and the actual exit time and the guard are recorded.                                                                 | P0           |
| QR-5   | A progress bar shows the pass stage: Generated, Out of Campus, Returned. It is visible to the student, security and admin.                                                                           | P0           |
| QR-6   | When the student returns, security scans the same QR (or searches the pass) and presses **Student In**. The actual entry time is saved, the status becomes Returned, and the QR expires permanently. | P0           |
| QR-7   | A pass is marked Overdue if the student has not returned after the incoming time plus a grace period (default 15 minutes). Overdue passes are highlighted on dashboards.                             | P0           |
| QR-8   | Clear error messages for: expired QR, already used, cancelled pass, invalid or tampered QR.                                                                                                          | P0           |
| QR-9   | Every scan and button action is stored in a scan log: who, when, what, result.                                                                                                                       | P0           |
| QR-10  | Manual fallback: security can search by pass number or student username if the camera fails.                                                                                                         | P1           |

5.6 Student dashboard (SDASH)

| **ID**  | **Requirement**                                                                                   | **Priority** |
| ------- | ------------------------------------------------------------------------------------------------- | ------------ |
| SDASH-1 | Summary cards: total passes taken, passes this week, passes this month, late returns.             | P0           |
| SDASH-2 | Live tracking card for the current pass with the progress bar from QR-5.                          | P0           |
| SDASH-3 | Weekly chart (passes per day) and monthly chart (passes per week or per day).                     | P0           |
| SDASH-4 | Timeline (Gantt-style) chart showing each outing as a bar from actual out time to actual in time. | P0           |
| SDASH-5 | Recent passes table with status badges.                                                           | P0           |

5.7 Admin and Security dashboard (ADASH)

| **ID**  | **Requirement**                                                                                                                                      | **Priority** |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ADASH-1 | Headline cards: total hostel strength, students present in hostel, students currently outside campus.                                                | P0           |
| ADASH-2 | Gate pass counts for today, this week, this month and this year.                                                                                     | P0           |
| ADASH-3 | Live table of students currently outside: photo, name, room, destination, out time, expected in time, overdue flag. Auto-refreshes every 30 seconds. | P0           |
| ADASH-4 | Trend chart of passes by day (last 30 days) and by month (this year).                                                                                | P0           |
| ADASH-5 | Security users see the same dashboard plus a prominent **Scan QR** button. Admin users also see management links (students, security staff).         | P0           |
| ADASH-6 | Export pass history to CSV with date filters.                                                                                                        | P1           |

6\. End-to-End Workflow

| **Step** | **Actor** | **Action**                                                                      | **System result**                                                                |
| -------- | --------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1        | Student   | Registers, logs in, completes profile (live photo, certificate, parent number). | Profile marked complete.                                                         |
| 2        | Student   | Fills the gate pass form (destination, reason, out time, in time) and submits.  | Pass saved with status **Generated**. QR created and shown.                      |
| 3        | Student   | Shows the QR code at the gate (phone or printed).                               | QR valid in its time window.                                                     |
| 4        | Security  | Scans the QR with the scanner page.                                             | Server checks signature, window and status. Student card is shown.               |
| 5        | Security  | Compares photo and details, presses **Done**.                                   | Status becomes **Out of Campus**. Exit time and guard saved. Progress bar moves. |
| 6        | Student   | Returns to campus and shows the same QR.                                        | Server confirms the pass is in Out state.                                        |
| 7        | Security  | Scans and presses **Student In**.                                               | Status becomes **Returned**. Entry time saved. QR expires permanently.           |
| 8        | Admin     | Opens dashboard at any time.                                                    | Sees live counts, who is outside, and who is overdue.                            |

6.1 Pass status lifecycle

| **Status** | **Meaning**                                       | **Moves to**            |
| ---------- | ------------------------------------------------- | ----------------------- |
| GENERATED  | Pass created, QR not yet scanned.                 | OUT, CANCELLED, EXPIRED |
| OUT        | Exit confirmed by security. Student is outside.   | RETURNED, OVERDUE       |
| OVERDUE    | Student is outside past incoming time plus grace. | RETURNED                |
| RETURNED   | Entry confirmed. QR is dead. Final state.         | None                    |
| EXPIRED    | QR window passed without exit scan. Final state.  | None                    |
| CANCELLED  | Student cancelled before exit. Final state.       | None                    |

> **Design decision:** The brief says the QR information is stored temporarily and saved to the database when security scans it. To keep verification safe, we **create the pass record in the database as soon as the student submits** (status Generated) and treat the QR as temporary through its expiry window. The scan then updates the same record and writes a scan log. This lets the server check every scan and avoids trusting data typed or carried on the phone.

7\. Data Model (MongoDB)

| **Collection**  | **Key fields**                                                                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users           | \_id, role (student\|admin\|security), username, email, passwordHash, isActive, createdAt                                                                                                                                        |
| studentProfiles | userId, fullName, phone, parentPhone, parentName, rollNo, department, year, hostelBlock, roomNo, permanentAddress, photoUrl, photoCapturedAt, hostelCertificateUrl, verificationStatus (pending\|verified\|rejected), isComplete |
| staffProfiles   | userId, fullName, phone, email, designation, securityIdNo, idCardPhotoUrl                                                                                                                                                        |
| gatePasses      | passNo, studentId, snapshot {fullName, roomNo, phone}, destination, reason, issuedAt, plannedOutAt, plannedInAt, qrNonce, qrValidFrom, qrValidUntil, status, actualOutAt, actualInAt, exitConfirmedBy, entryConfirmedBy, isLate  |
| scanLogs        | passId, actorId, action (VERIFY\|EXIT_CONFIRMED\|ENTRY_CONFIRMED\|REJECTED), result, reason, createdAt                                                                                                                           |
| settings        | qrGraceBeforeMinutes, qrValidityMinutes, overdueGraceMinutes, maxPassDurationHours, hostelTotalStrength                                                                                                                          |

Indexes: unique on users.username and users.email; gatePasses on (studentId, status), (status, plannedInAt) and issuedAt; scanLogs on passId. Time is stored in UTC and shown in IST (Asia/Kolkata).

8\. QR Code Design and Anti-Misuse

A screenshot of a QR can be shared. The QR alone must therefore never be enough to let someone out. Our controls:

- **Signed token.** The QR holds a JWT or HMAC token with pass ID, random nonce and expiry. The server rejects any tampered token.

- **No personal data in the QR.** If someone scans it with a normal phone, they learn nothing.

- **Server-side state check.** A pass can leave only once (Generated to Out) and enter only once (Out to Returned). A second exit scan is rejected.

- **Photo match.** The guard sees the student's live photo and must visually confirm it before pressing Done.

- **Short validity window** around the planned out time (QR-2).

- **Audit trail.** Every scan, including rejected ones, is logged with the guard and time (QR-9).

- **Security-only scanning.** The verify and confirm APIs accept only the Security and Admin roles.

Libraries (suggested): qrcode (generate), html5-qrcode or react-qr-scanner (scan), jsonwebtoken (sign).

9\. API Outline

Base path /api/v1. All routes except register and login need authentication. Final contracts are written inside each GitHub issue.

| **Method** | **Endpoint**               | **Role**        | **Purpose**                                   |
| ---------- | -------------------------- | --------------- | --------------------------------------------- |
| POST       | /auth/register             | Public          | Student registration                          |
| POST       | /auth/login                | Public          | Login for all roles                           |
| POST       | /auth/logout               | Any             | Clear session                                 |
| GET        | /auth/me                   | Any             | Current user and role                         |
| POST       | /admin/security            | Admin           | Create security account                       |
| GET        | /admin/security            | Admin           | List security staff                           |
| PATCH      | /admin/security/:id        | Admin           | Edit or deactivate                            |
| GET / PUT  | /students/me/profile       | Student         | Read and update own profile                   |
| POST       | /students/me/photo         | Student         | Upload live photo                             |
| POST       | /students/me/certificate   | Student         | Upload hostel certificate                     |
| GET        | /admin/students            | Admin           | List and search students                      |
| PATCH      | /admin/students/:id/verify | Admin           | Verify or reject profile (P1)                 |
| GET / PUT  | /staff/me/profile          | Admin, Security | Read and update own profile                   |
| POST       | /gate-passes               | Student         | Create gate pass and QR                       |
| GET        | /gate-passes/me            | Student         | My pass history                               |
| GET        | /gate-passes/:id           | Student, Staff  | Pass detail with status                       |
| PATCH      | /gate-passes/:id/cancel    | Student         | Cancel before exit                            |
| POST       | /scan/verify               | Security, Admin | Verify QR token, return student card          |
| POST       | /scan/:passId/exit         | Security, Admin | Confirm exit (Done)                           |
| POST       | /scan/:passId/entry        | Security, Admin | Confirm entry (Student In)                    |
| GET        | /scan/search?q=            | Security, Admin | Manual lookup (P1)                            |
| GET        | /dashboard/student         | Student         | Counts, weekly and monthly series, timeline   |
| GET        | /dashboard/summary         | Security, Admin | Strength, present, out, today/week/month/year |
| GET        | /dashboard/out-now         | Security, Admin | Students currently outside, overdue flag      |
| GET        | /reports/passes.csv        | Admin           | CSV export (P1)                               |

10\. Non-Functional Requirements

| **Area**      | **Requirement**                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Security      | HTTPS only; bcrypt; JWT in httpOnly secure cookie; helmet; CORS allow-list; rate limiting on auth and scan routes; input validation (Zod or Joi) on every route; protection against NoSQL injection; file type and size checks on uploads. |
| Privacy       | Student and parent data is personal data. Collect only what is listed. Restrict access by role. Uploaded documents are stored privately and served by short-lived signed URLs. Follow India's DPDP Act 2023 principles and college policy. |
| Performance   | QR verify API responds in under 2 seconds. Dashboard loads in under 3 seconds for up to 2,000 students.                                                                                                                                    |
| Usability     | Mobile-first. The scanner page must work on an ordinary Android phone in a browser with one-hand use and large buttons.                                                                                                                    |
| Reliability   | Daily database backups. Scan actions are atomic, so two guards cannot confirm the same exit twice.                                                                                                                                         |
| Auditability  | Scan logs are append-only. Admin actions are logged.                                                                                                                                                                                       |
| Time          | All times stored in UTC and displayed in IST. Server clock is the only source of truth for validity.                                                                                                                                       |
| Compatibility | Latest Chrome, Edge, Safari and Firefox. Camera features require HTTPS.                                                                                                                                                                    |
| Code quality  | ESLint and Prettier, PR review by at least one other developer, tests for the pass state machine and scan APIs.                                                                                                                            |

11\. Technical Approach and Team Plan

11.1 Proposed stack

| **Layer**         | **Choice**                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| Frontend          | React (Vite), React Router, Tailwind CSS, Axios, TanStack Query, Recharts, html5-qrcode         |
| Backend           | Node.js, Express, Mongoose, JWT, bcrypt, Zod, Multer, node-cron, qrcode, pdfkit or jsPDF        |
| Database          | MongoDB Atlas                                                                                   |
| File storage      | Cloudinary or AWS S3 (private files, signed URLs)                                               |
| Tooling           | GitHub (issues, projects, Actions), ESLint, Prettier, Jest/Vitest, Playwright for the main flow |
| Hosting (staging) | Render or Railway for API, Vercel or Netlify for web, MongoDB Atlas free or shared tier         |

11.2 Repository and workflow

- One repository with two folders: /client and /server. Branches: main (stable), develop (integration), feature/ISSUE-ID-short-name.

- Every issue maps to one PR. PRs need one approval and passing CI before merge.

- API contract is written in the issue before frontend and backend start, so both sides can work in parallel.

11.3 Suggested ownership

| **Developer** | **Primary area**                                                      |
| ------------- | --------------------------------------------------------------------- |
| Backend A     | Auth, RBAC, users, admin-created security accounts                    |
| Backend B     | Gate pass model, state machine, QR signing, scan APIs, cron jobs      |
| Backend C     | Profiles and uploads, dashboard aggregation APIs, reports, deployment |
| Frontend A    | App shell, auth pages, route guards, profile forms, camera capture    |
| Frontend B    | Gate pass form, pass card, history, student dashboard and charts      |
| Frontend C    | Security scanner, verification card, admin and security dashboard     |

11.4 Milestones (proposal: 2-week sprints, about 9 weeks)

| **Sprint** | **Focus**                                                         | **Exit criteria**                                             |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------- |
| 0 (1 week) | Setup: repos, CI, boilerplate, UI kit, DB, upload service         | Hello-world deployed; everyone can run locally                |
| 1          | Auth, RBAC, student profile                                       | Student registers, logs in, completes profile with live photo |
| 2          | Gate pass creation, QR, student pass views, security profile      | Student can create a pass and see QR and history              |
| 3          | Scanner flow: verify, exit, entry, expiry, overdue                | Full end-to-end flow works on staging                         |
| 4          | Dashboards (student and admin/security), P1 items, QA, UAT, fixes | Pilot sign-off by Hostel Rector and security head             |

12\. Roadmap After MVP

| **Phase** | **Features**                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 2   | Warden approval and rejection with remarks; email and SMS or WhatsApp alerts to parents; overdue alerts to warden; pass types (day, night, weekend, emergency, home leave). |
| Phase 3   | Reports and exports by student, block and date; blacklist and restrictions; attendance and meal-count integration; multi-hostel support.                                    |
| Phase 4   | Face match or biometric at the gate; progressive web app with offline scanning; analytics for repeated late returns.                                                        |

13\. Risks and Open Questions

13.1 Risks

| **Risk**                                     | **Impact**                        | **Mitigation**                                                                           |
| -------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| Screenshot of QR shared with another student | Unauthorised exit                 | Signed token, single-use states, photo match, audit log (section 8)                      |
| Weak or no internet at the gate              | Scans fail                        | Use campus Wi-Fi or mobile data; manual search fallback; PWA offline mode in later phase |
| Camera permissions or old phones             | Live photo or scanning fails      | Test on common devices early; clear help screens                                         |
| Fake registrations by non-students           | Misuse of system                  | Admin verification (AUTH-8) and a roll-number check                                      |
| Students forget to show QR on return         | Pass stays open and shows overdue | Manual search by pass number; guard training                                             |
| Team new to QR or camera APIs                | Schedule slip                     | Early spike issue in Sprint 0                                                            |

13.2 Questions to confirm with the hostel office

- Should the first release truly issue passes automatically, or does the warden need to approve first? (Recommended: automatic for MVP, approval in Phase 2.)

- Are overnight and multi-day passes needed, or only same-day passes?

- What are the default values for QR validity, overdue grace and maximum pass duration?

- Can the college give us a roll-number list so we can check registrations?

- Which devices will security use at the gate: personal phone, college phone or a fixed PC with a webcam?

- Is there one hostel block or several, and are boys and girls hostels handled in the same system?

- Where will the system be hosted long term, and who maintains it after the project?

13.3 Assumptions

- The college can provide internet access at the gate.

- Students have a smartphone with a camera.

- A single hostel is used for the pilot.

Appendix A. Issue Breakdown for GitHub

This list is the starting backlog. Each row becomes one GitHub issue sized for about 1 to 3 days of work. Track: **FE** frontend, **BE** backend, **Lead** team lead, **Both** frontend and backend.

Epic E0: Project setup and DevOps (Sprint 0)

| **Issue ID** | **Title**                                                                 | **Track** | **Priority** |
| ------------ | ------------------------------------------------------------------------- | --------- | ------------ |
| SETUP-01     | Init repo with /client and /server, ESLint, Prettier, Husky, README       | Lead      | P0           |
| SETUP-02     | Express boilerplate: config, error handler, logger, helmet, CORS          | BE        | P0           |
| SETUP-03     | MongoDB Atlas, Mongoose connection, env handling                          | BE        | P0           |
| SETUP-04     | React + Vite + Tailwind + Router + Axios instance + layout shell          | FE        | P0           |
| SETUP-05     | UI kit: button, input, modal, toast, table, status badge, loader          | FE        | P0           |
| SETUP-06     | GitHub: branch rules, PR template, issue templates, CI for lint and tests | Lead      | P0           |
| SETUP-07     | File upload service: Multer, Cloudinary or S3, type and size validation   | BE        | P0           |
| SETUP-08     | Spike: browser camera capture and QR scan proof of concept                | FE        | P0           |

Epic E1: Authentication and roles (AUTH)

| **Issue ID** | **Title**                                                          | **Track** | **Priority** |
| ------------ | ------------------------------------------------------------------ | --------- | ------------ |
| AUTH-BE-01   | User model and student registration API with validation            | BE        | P0           |
| AUTH-BE-02   | Login, logout, me APIs with JWT httpOnly cookie                    | BE        | P0           |
| AUTH-BE-03   | RBAC middleware and protected route helpers                        | BE        | P0           |
| AUTH-BE-04   | Admin seed script and create/list/deactivate security accounts API | BE        | P0           |
| AUTH-BE-05   | Rate limiting and brute-force protection on auth routes            | BE        | P0           |
| AUTH-BE-06   | Forgot and reset password by email                                 | BE        | P1           |
| AUTH-FE-01   | Student registration page with validation                          | FE        | P0           |
| AUTH-FE-02   | Login page with role-based redirect                                | FE        | P0           |
| AUTH-FE-03   | Auth context, protected routes, 401 handling, logout               | FE        | P0           |

Epic E2: Profiles (PROF)

| **Issue ID** | **Title**                                                                | **Track** | **Priority** |
| ------------ | ------------------------------------------------------------------------ | --------- | ------------ |
| PROF-BE-01   | StudentProfile model with GET and PUT profile APIs and completion flag   | BE        | P0           |
| PROF-BE-02   | Live photo and hostel certificate upload endpoints                       | BE        | P0           |
| PROF-BE-03   | StaffProfile model and APIs for Admin and Security (incl. ID card photo) | BE        | P0           |
| PROF-BE-04   | Admin list and search students; verify or reject profile                 | BE        | P0 / P1      |
| PROF-FE-01   | Student profile multi-step form with completion indicator                | FE        | P0           |
| PROF-FE-02   | Live camera capture component with retake and permission errors          | FE        | P0           |
| PROF-FE-03   | Hostel certificate upload with preview and size/type errors              | FE        | P0           |
| PROF-FE-04   | Security profile page and Admin screens for security staff and students  | FE        | P0           |

Epic E3: Gate pass and QR generation (GP)

| **Issue ID** | **Title**                                                                 | **Track** | **Priority** |
| ------------ | ------------------------------------------------------------------------- | --------- | ------------ |
| GP-BE-01     | GatePass model, pass number generator, status enum and transition rules   | BE        | P0           |
| GP-BE-02     | Create pass API: validation, profile-complete check, one-active-pass rule | BE        | P0           |
| GP-BE-03     | QR token signing service with validity window and nonce                   | BE        | P0           |
| GP-BE-04     | List, detail and cancel pass APIs                                         | BE        | P0           |
| GP-BE-05     | Cron job: auto-expire unscanned passes and flag overdue                   | BE        | P0           |
| GP-FE-01     | Create gate pass form with prefilled fields and validation                | FE        | P0           |
| GP-FE-02     | Digital pass card with photo, details and QR                              | FE        | P0           |
| GP-FE-03     | Pass history list with filters and cancel action                          | FE        | P0           |
| GP-FE-04     | Reusable status progress bar (Generated, Out, Returned)                   | FE        | P0           |
| GP-FE-05     | Download pass as PDF or image                                             | FE        | P1           |

Epic E4: Security scanner (SCAN)

| **Issue ID** | **Title**                                                             | **Track** | **Priority** |
| ------------ | --------------------------------------------------------------------- | --------- | ------------ |
| SCAN-BE-01   | Verify API: check signature, window, status; return student card      | BE        | P0           |
| SCAN-BE-02   | Confirm exit API with atomic status update                            | BE        | P0           |
| SCAN-BE-03   | Confirm entry API; expire QR; compute late flag                       | BE        | P0           |
| SCAN-BE-04   | ScanLog model and logging on every action, including rejections       | BE        | P0           |
| SCAN-BE-05   | Manual search by pass number or username                              | BE        | P1           |
| SCAN-FE-01   | Camera QR scanner page, mobile-first                                  | FE        | P0           |
| SCAN-FE-02   | Student verification card with Done and Student In buttons            | FE        | P0           |
| SCAN-FE-03   | Error states (expired, used, cancelled, invalid) and manual search UI | FE        | P0 / P1      |

Epic E5: Dashboards (DASH)

| **Issue ID** | **Title**                                                                 | **Track** | **Priority** |
| ------------ | ------------------------------------------------------------------------- | --------- | ------------ |
| DASH-BE-01   | Student stats API: totals, weekly and monthly series, timeline data       | BE        | P0           |
| DASH-BE-02   | Admin/Security summary API: strength, present, out, today/week/month/year | BE        | P0           |
| DASH-BE-03   | Currently-out and overdue list API                                        | BE        | P0           |
| DASH-BE-04   | CSV export API with date filters                                          | BE        | P1           |
| DASH-FE-01   | Student dashboard: summary cards and weekly/monthly charts                | FE        | P0           |
| DASH-FE-02   | Student timeline (Gantt-style) chart                                      | FE        | P0           |
| DASH-FE-03   | Admin/Security dashboard: headline cards and period counts                | FE        | P0           |
| DASH-FE-04   | Live out-of-campus table with auto refresh and overdue highlight          | FE        | P0           |

Epic E6: Quality and release (QA)

| **Issue ID** | **Title**                                                        | **Track** | **Priority** |
| ------------ | ---------------------------------------------------------------- | --------- | ------------ |
| QA-01        | Unit and integration tests for pass state machine and scan APIs  | BE        | P0           |
| QA-02        | End-to-end test of the full flow (Playwright or Cypress)         | Both      | P0           |
| QA-03        | Security checklist review (OWASP top 10, uploads, RBAC, cookies) | Lead      | P0           |
| QA-04        | Seed script with demo students, passes and staff                 | BE        | P0           |
| QA-05        | Staging deployment and environment configuration                 | Lead      | P0           |
| QA-06        | UAT with hostel office and security; bug-fix sprint              | Both      | P0           |
| QA-07        | User guides for student, security and admin                      | Lead      | P1           |

A.1 Labels

Type: feature, bug, chore, spike, docs. Area: frontend, backend, devops. Priority: P0, P1. Epic: E0 to E6. Status uses the GitHub Project board columns: Backlog, Ready, In progress, In review, Done.

A.2 Issue template

| **Section**                 | **What to write**                                                   |
| --------------------------- | ------------------------------------------------------------------- |
| Title                       | \[ISSUE-ID\] Short action phrase                                    |
| Context                     | Why this is needed. Link the PRD requirement ID (for example QR-6). |
| Scope                       | What is included and what is not.                                   |
| API contract / UI reference | Request, response, error codes; or Figma or sketch link.            |
| Acceptance criteria         | Checklist of testable conditions (Given / When / Then).             |
| Dependencies                | Issues that must be done first.                                     |
| Estimate                    | S (up to 1 day), M (2 days), L (3 days). Split anything larger.     |

A.3 Definition of Done

- Code merged to develop through a reviewed PR; CI passes.

- Acceptance criteria all checked.

- Input validation and role checks are in place.

- Tests added for new business logic.

- Works on a mobile viewport (for frontend issues).

- API changes documented in the issue or README.
