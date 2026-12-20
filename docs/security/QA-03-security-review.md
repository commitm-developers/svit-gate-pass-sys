# QA-03 Security Checklist Review

- **Issue:** #54 (`QA-03` — Security checklist review: OWASP Top 10, uploads, RBAC, cookies)
- **PRD Reference:** NFR Security (§10), QR & Anti-Misuse (§8), CONTRIBUTING §11
- **Branch:** `chore/qa-03-security-review` (supersedes closed PR #126 / `origin/feature/QA-03-security-review`)
- **Date:** 2026-12-19

## 1. Dependency Audit (`npm audit`)

| Workspace  | Before Fix                                                                                                                          | After Fix             | Notes                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------ |
| Root (`.`) | 0 vulnerabilities                                                                                                                   | 0 vulnerabilities     | Verified via `npm audit --omit=dev`                    |
| `server/`  | 1 moderate (`semver` `GHSA-rfgr-cjwv-66j6`), 1 critical dev (`vite` `GHSA-p4f5-76q4-ffq7`)                                          | **0 vulnerabilities** | Fixed via non-breaking `npm --prefix server audit fix` |
| `client/`  | 3 high (`follow-redirects` `GHSA-mrwp-f3q8-3g9p`, `react-router` / `react-router-dom` `GHSA-2rq8-3rm6-2w8f`, `GHSA-qhgm-jj2j-75wj`) | **0 vulnerabilities** | Fixed via non-breaking `npm --prefix client audit fix` |

## 2. OWASP Top 10 & Controls Checklist

| Area                              | Control / Check                               | Status | Evidence / Action Taken                                                                                                                                                                                                                       |
| --------------------------------- | --------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A01 Broken Access Control**     | Default-deny RBAC on all API routes           | Pass   | `protectRoute(authenticate, ...)` on `admin`, `profile`, `staff-profile`, `gate-passes`, `dashboard` routes. Public routes limited to `/health` and auth entry points.                                                                        |
| **A01 IDOR / Ownership**          | Student pass & profile scoping from JWT       | Pass   | `loadPassForUser` returns `404 NOT_FOUND` for cross-student pass reads/cancels; `role`, `studentId`, and `status` are never taken from `req.body`.                                                                                            |
| **A01 CSRF (`SameSite=None`)**    | Origin / Referer enforcement on mutations     | Fixed  | Added `verifyRequestOrigin` in `server/src/config/cors.js` and mounted in `server/src/app.js` to reject disallowed `Origin` / `Referer` headers with `403 CORS_NOT_ALLOWED`.                                                                  |
| **A02 Cryptographic Failures**    | Separate `JWT_SECRET` and `QR_SECRET`         | Fixed  | `server/src/config/env.js` now rejects startup when `JWT_SECRET === QR_SECRET` and validates `CLIENT_URL` contains valid `http(s)` origins.                                                                                                   |
| **A02 JWT Hardening**             | Algorithm pinning (`HS256`)                   | Fixed  | Explicitly pinned `algorithm: "HS256"` / `algorithms: ["HS256"]` in `auth.service.js`, `auth.middleware.js`, and `qr.service.js`.                                                                                                             |
| **A02 Passwords & Cookies**       | bcrypt hashing, `httpOnly` cookie, revocation | Pass   | `bcrypt` cost 10 with 72-byte cap (`auth.validator.js`); `httpOnly`, `secure` (prod), `sameSite: "none"` (prod) / `"lax"` (dev); `tokenVersion` revocation on logout/password reset/deactivate.                                               |
| **A03 Injection**                 | Zod validation & NoSQL safety                 | Pass   | Zod schemas validate request bodies/params/queries; `escapeRegex` used in `admin.service.js`.                                                                                                                                                 |
| **A03 CSV Formula Injection**     | Neutralize formula prefixes on CSV export     | Fixed  | `escapeCsvValue` in `dashboard.service.js` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`.                                                                                                                                          |
| **A03 XSS**                       | No raw HTML sinks or JS-readable tokens       | Pass   | Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, or token storage in `localStorage`/`sessionStorage`; email HTML escapes `name` and `resetUrl`.                                                                           |
| **A04 Insecure Design / Abuse**   | Rate limiting on auth and scan routes         | Fixed  | Auth routes rate-limited via shared Mongo store in production (`auth.rateLimit.js`); added `scanRateLimiter` (`SCAN_RATE_LIMIT_WINDOW_MS`, `SCAN_RATE_LIMIT_MAX`) on `/verify`, `/verify/exit`, `/verify/entry`, and `/verify/search`.        |
| **A04 Pass State Machine**        | Single-use atomic exit/entry transitions      | Pass   | `transitionPassStatusAtomically` enforces `GENERATED -> OUT -> RETURNED` and prevents double-exit / replay.                                                                                                                                   |
| **A05 Security Misconfiguration** | Express & SPA HTTP security headers           | Fixed  | Server uses `helmet()`, `x-powered-by` disabled, `10kb` JSON/urlencoded body limits. Added `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (`camera=(self)`), and baseline `CSP` to `client/nginx.conf`. |
| **A06 Vulnerable Components**     | Zero known Critical/High/Moderate CVEs        | Fixed  | Cleared all advisories across root, `server/`, and `client/` (see §1).                                                                                                                                                                        |
| **A07 Auth Enumeration**          | Constant-work login check on unknown users    | Fixed  | `loginUser` in `auth.service.js` executes `bcrypt.compare` against a lazy dummy hash when no user matches.                                                                                                                                    |
| **A08 File Upload Integrity**     | Magic-byte validation & private storage       | Fixed  | Added `hasValidFileSignature` in `upload.middleware.js` validating JPEG, PNG, WebP, and PDF binary headers before accepting uploads; Cloudinary stores assets as `type: "private"` (5 MB max, 1 file).                                        |
| **A08 Signed URL Hygiene**        | Short-lived signed URLs on reads              | Fixed  | `dashboard.service.js` (`getCurrentlyOutList`) now refreshes `photoUrl` via `withFreshSignedUrl` (matching `scan.service.js`, `student.service.js`, and `gatePass.service.js`).                                                               |
| **A09 Logging & Monitoring**      | No secrets/tokens in logs; append-only audit  | Fixed  | Extended Pino `REDACT_PATHS` in `logger.js` with `req.body.code`, `*.qrToken`, `*.resetUrl`, and `*.passwordResetTokenHash`. `ScanLog` remains append-only (`updatedAt: false`).                                                              |
| **A10 SSRF**                      | Restricted outbound requests                  | Pass   | Outbound HTTP calls restricted to fixed `https://api.resend.com/emails` (`email.service.js`) and Cloudinary SDK (`upload.service.js`).                                                                                                        |

## 3. Deferred / Follow-Up Items (Low / Medium)

Log as separate issues if desired before scale-out:

- **Low:** Delete previous `livePhoto` asset in `student.service.js` and previous `idCardPhoto` in `staffProfile.service.js` on re-upload (matching `hostelCertificate` cleanup).
- **Low:** Move `exportGatePassesCsv` query parsing in `dashboard.controller.js` into a Zod schema while preserving `400 INVALID_VALUE` contract.
- **Medium (existing note in `gatePass.service.js`):** Replace check-then-create one-active-pass rule with a DB-level partial unique index to eliminate concurrent creation races.
