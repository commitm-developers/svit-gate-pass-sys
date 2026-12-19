# Staging Deployment & Environment Guide

This guide covers deploying the SVIT Gate Pass System (SGPS) to staging over HTTPS, running the API in Docker, hosting the React SPA on Cloudflare Pages, and verifying the deployment with smoke tests.

---

## 1. Architecture Overview

| Layer    | Service                   | HTTPS | Notes                                                    |
| -------- | ------------------------- | ----- | -------------------------------------------------------- |
| Frontend | **Cloudflare Pages**      | Yes   | Serves `client/dist` with SPA fallback (`_redirects`)    |
| Backend  | **Render** or **Railway** | Yes   | Runs `server/Dockerfile`; `trust proxy` enabled in prod  |
| Database | **MongoDB Atlas**         | TLS   | `mongodb+srv://` connection string with DB name included |
| Media    | **Cloudinary**            | Yes   | Stores student photos, certificates, and staff ID photos |
| Email    | **Resend** (or `console`) | Yes   | Password reset emails                                    |

> [!IMPORTANT]
> **Never commit `.env` files or secrets.** All secrets are configured in the hosting provider's environment variable dashboard.

---

## 2. Database Setup (MongoDB Atlas)

1. Create a free/shared M0 cluster in MongoDB Atlas.
2. Create a database user with read/write access to the `svit-gate-pass` database.
3. Under **Network Access**, allow access from your API host's outbound IPs (or `0.0.0.0/0` for dynamic free-tier IPs on Render/Railway, protected by strong credentials).
4. Copy the `mongodb+srv://` URI and **include the database name** before the query string:
   ```text
   mongodb+srv://<user>:<password>@<cluster>.mongodb.net/svit-gate-pass?retryWrites=true&w=majority
   ```

---

## 3. Running & Learning Docker Locally (Backend)

`server/Dockerfile` packages the Express API into a lightweight Node 22 Alpine image running as the non-root `node` user.

### Build the image

From the repository root:

```bash
docker build -t sgps-api -f server/Dockerfile server
```

### Run the container locally

Pass your local `server/.env` file (never baked into the image) and map port `5000`:

```bash
docker run --rm -p 5000:5000 --env-file server/.env --name sgps-api-local sgps-api
```

> If your local MongoDB runs on the host machine (not Atlas), use `host.docker.internal` instead of `127.0.0.1` in `MONGODB_URI`, or pass `--network host` on Linux.

Verify the container is healthy:

```bash
curl http://localhost:5000/api/v1/health
```

---

## 4. Backend Deployment (Render or Railway via Docker)

### Option A: Render (using `render.yaml`)

1. Connect the GitHub repository in Render (**New -> Blueprint**).
2. Render detects `render.yaml` (`runtime: docker`, `dockerfilePath: ./server/Dockerfile`, `healthCheckPath: /api/v1/health`).
3. Fill in all `sync: false` secrets in the Render dashboard:
   - `MONGODB_URI`: Atlas `mongodb+srv://` URI
   - `JWT_SECRET`: 48-byte hex string (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `QR_SECRET`: a **different** 48-byte hex string
   - `CLIENT_URL`: your Cloudflare Pages HTTPS URL (e.g. `https://sgps-staging.pages.dev`)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `EMAIL_PROVIDER` (`console` or `resend`), `RESEND_API_KEY`, `EMAIL_FROM`
   - `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`

### Option B: Railway

1. Create a new project -> **Deploy from GitHub repo**.
2. Set **Root Directory** to `server` (Railway will automatically detect `server/Dockerfile`).
3. Add the same environment variables listed above in the Railway **Variables** tab.
4. Generate a public HTTPS domain in **Settings -> Networking**.

### Seed the initial admin account

Run once against the staging database (via Render Shell, Railway CLI, or locally pointing to staging `MONGODB_URI`):

```bash
npm --prefix server run seed
```

---

## 5. Frontend Deployment (Cloudflare Pages)

Cloudflare Pages is recommended over standalone Workers for `client/` because the frontend is a pure static Vite + React SPA (`client/dist`) with no server-side edge runtime needed.

1. In the Cloudflare dashboard, go to **Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Configure the build settings:
   - **Root directory**: `client`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Add the environment variable (Production & Preview):
   - `VITE_API_URL=https://<your-api-host>/api/v1`
4. `client/public/_redirects` (`/* /index.html 200`) is automatically copied into `dist/` so deep links (e.g. `/student/passes`, `/security/scanner`) resolve cleanly.
5. After Cloudflare assigns `https://<project>.pages.dev`, ensure `CLIENT_URL` on the API host matches that exact HTTPS origin so CORS and `SameSite=None; Secure` cookies work.

---

## 6. Staging Smoke Test

### Automated Smoke Test

Run the built-in smoke test script against your staging HTTPS URLs:

```bash
STAGING_API_URL=https://<your-api-host> STAGING_WEB_URL=https://<your-pages-site>.pages.dev npm run smoke-test
```

This verifies:

1. Both URLs use `https://`.
2. `GET /api/v1/health` returns `200` with `{"status":"ok","database":"connected"}`.
3. `GET <webUrl>` returns `200`.
4. CORS preflight `OPTIONS /api/v1/health` allows the Cloudflare Pages origin with `Access-Control-Allow-Credentials: true`.

### Manual End-to-End Smoke Checklist

1. **Auth & HTTPS Cookie**: Open the Cloudflare Pages URL over `https://`, log in as a student, and confirm DevTools shows the `httpOnly`, `Secure`, `SameSite=None` cookie is set and `/student` loads.
2. **Profile & Upload**: Upload a profile photo/certificate and verify it loads from Cloudinary over `https://`.
3. **Pass Creation & QR**: Create a gate pass and confirm the QR code renders.
4. **Security Scanner (HTTPS Camera)**: On a mobile phone over `https://`, log in as security, open `/security/scanner`, grant camera permission, scan the QR pass, and confirm **Exit** (`OUT`) and **Entry** (`RETURNED`) transitions succeed.
5. **Admin Dashboard**: Log in as admin, verify `/admin` summary counts, and test CSV export.
