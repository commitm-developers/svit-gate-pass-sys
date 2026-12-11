# QA-03 Security Review Checklist

Linked issue: #54 (QA-03) · PRD: NFR Security · Reviewed against `develop` content at the time of the review (plus this branch's fixes).

## Method

Manual code review of server (Express/Mongoose), client (React/Vite), and dependency trees (`npm audit` on both packages), mapped to the OWASP Top 10 (2021) plus the upload, RBAC, and cookie areas named in the issue. Evidence points at the enforcing code so a re-review can re-verify quickly.

## OWASP checklist

| #   | Area                                     | Verdict         | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 | Broken access control                    | Pass            | Every route is behind `protectRoute(authenticate, ...roles)` (default-deny 401/403 in `server/src/middleware/rbac.middleware.js`); the only public route is `GET /health` (no data). Student-scoped queries filter by the token user id in services; role/status are never taken from request bodies (allowlisted fields in `student.service.js` `upsertOwnProfile`, zod schemas). Per-request `isActive` check in `auth.middleware.js`. |
| A02 | Cryptographic failures                   | Pass            | bcrypt (10 rounds) password hashing; passwords never returned (`passwordHash` stripped in `user.model.js` JSON transform); JWT and QR secrets are separate env secrets with minimum-length zod validation (`config/env.js`); QR tokens carry only pass id + nonce + window (`qr.service.js`). One timing fix applied (see Fixes).                                                                                                        |
| A03 | Injection                                | Pass            | Mongoose queries use bound parameters from validated input; route params validated as ObjectIds (`validate(..., "params")`); zod schemas on all bodies. No string-built queries found.                                                                                                                                                                                                                                                   |
| A04 | Insecure design                          | Pass with notes | Rate limits on register/login; scan confirmations are atomic state-machine transitions (replay-safe); manual search is exact-match only. Residual design notes are logged as findings #123–#125.                                                                                                                                                                                                                                         |
| A05 | Security misconfiguration                | Pass            | `helmet()` + `x-powered-by` disabled (`app.js`); JSON/urlencoded bodies capped at 10kb; CORS is an explicit origin allowlist with credentials (`config/cors.js`); `trust proxy` only in production; error handler hides internals in production (`middleware/errorHandler.js`); only `.env.example` files are tracked.                                                                                                                   |
| A06 | Vulnerable components                    | Fixed           | See "Dependencies" below — client had 1 critical + 3 high, now 0 in both packages.                                                                                                                                                                                                                                                                                                                                                       |
| A07 | Identification & authentication failures | Pass with notes | Generic "Invalid credentials" for unknown user or wrong password; bcrypt compare now runs in both cases (timing fix); login/register rate-limited (`auth.rateLimit.js`); password policy min 8 chars + letter + number. Residuals: #123 (no revocation), #124 (limiter scope), #125 (72-byte cap).                                                                                                                                       |
| A08 | Software & data integrity failures       | Pass            | No dynamic code evaluation or unsafe deserialization found; JSON-only bodies; lockfiles committed; CI runs `npm ci`. QR token algorithm confusion is not possible with symmetric-secret verification defaults (HS* only for string secrets).                                                                                                                                                                                             |
| A09 | Security logging & monitoring failures   | Pass            | Pino redaction for authorization/cookie/set-cookie/password/token paths (`utils/logger.js`); 5xx errors logged server-side with request ids; scan attempts are audit-logged on the scan stack (SCAN-BE-04, pending merge — re-verify at that point).                                                                                                                                                                                     |
| A10 | SSRF                                     | Pass            | No server-side URL fetching from user input found.                                                                                                                                                                                                                                                                                                                                                                                       |

## Cookies (named area)

Pass. Auth cookie is `httpOnly`, `secure` in production, `sameSite=lax` (dev) / `none` (prod, required for cross-site credentialed CORS), `path=/`, max-age derived from JWT expiry (`auth.service.js` `getAuthCookieOptions`). Logout clears with matching options. No tokens in `localStorage`/`sessionStorage` anywhere in the client. Residual: sessions cannot be revoked server-side (#123).

## RBAC (named area)

Pass. Route inventory (server): admin router is admin-only for all routes; student profile router is student-only; gate-pass create is student-only, list/detail student-or-staff with owner scoping in the service, cancel owner-or-admin, scan verify/exit security-or-admin. Role is re-read from the database on every authenticated request, so role changes/deactivation take effect immediately.

## Uploads (named area)

No upload endpoints are exposed on `develop` yet (profile photo/certificate uploads land with PROF-BE-02, PR #118). The shared `server/src/services/upload.service.js` stores files as private Cloudinary uploads and serves 300-second signed URLs (`getSignedFileUrl`), with `assertCloudinaryReady` failing closed when storage is unconfigured. Re-audit the multer type/size validation when #118 merges.

## Dependencies

`npm audit` results at review time:

- Server: **0 vulnerabilities** (all severities).
- Client: **1 critical + 3 high** before the fix:
  - `cross-spawn` critical/high — Windows command/argument injection (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f), transitive.
  - `follow-redirects` high — cross-realm sensitive header handling (GHSA-mrwp-f3q8-3g9p).
  - `react-router` / `react-router-dom` high — SSR route-manifest DoS and prototype pollution advisories (GHSA-2rq8-3rm6-2w8f, GHSA-qhgm-jj2j-75wj). Note: the SSR advisory does not exercise this Vite SPA at runtime, but the dependency is updated regardless.
- Fix: `npm audit fix` in `client/` (lockfile-only, 5 packages changed). Re-audit: **0 vulnerabilities** in both packages. Client lint/tests/build re-verified after the bump.

## Fixes applied in this branch

1. **Client dependency vulnerabilities (critical/high)** — lockfile updates via `npm audit fix`; both packages now audit clean.
2. **Login timing oracle (low)** — `loginUser` skipped `bcrypt.compare` for unknown identifiers, leaking account existence via response timing. It now always compares (against a dummy hash for unknown users) and returns the same 401. Covered by the existing `auth.login` integration test for nonexistent users.

## Findings logged as issues (not fixed here)

- #123 (medium) — JWT sessions cannot be revoked on logout; copied tokens stay valid until expiry.
- #124 (low) — Auth rate limiting is per-instance in-memory and IP-only.
- #125 (low) — Password policy allows >72-byte passwords beyond the bcrypt limit.

No critical or high findings remain open after this branch, satisfying the "fixed before UAT" criterion for the severities above.
