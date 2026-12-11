# Staging Deployment & Environment Configuration (QA-05)

Linked issue: #56 (QA-05) · PRD: Tech approach · Dependency: SETUP-06 (client Dockerfile/nginx)

This runbook wires the existing images into a deployable staging stack with HTTPS termination and documents the smoke test. Actual provisioning (buying the host, DNS, certificates) is an operator action on the chosen host; everything the repo must provide for it lives here.

## Topology

```
Internet ──HTTPS──▶ Caddy (443, automatic certificates)
                     ├─ $WEB_DOMAIN ─▶ web (nginx SPA)        ─▶ browser
                     └─ $API_DOMAIN ─▶ api (Express, :5000)    ─▶ mongo (internal only)
```

| Service | Image/build                              | Notes                                                                   |
| ------- | ---------------------------------------- | ----------------------------------------------------------------------- |
| `caddy` | `caddy:2-alpine` + `docker/Caddyfile`    | Terminates TLS for both domains; publishes 80/443 only.                 |
| `web`   | `client/Dockerfile` (Vite build → nginx) | Built with `VITE_API_URL=https://$API_DOMAIN/api/v1`.                   |
| `api`   | `server/Dockerfile`                      | `node src/server.js`, non-root, Docker healthcheck on `/api/v1/health`. |
| `mongo` | `mongo:7`                                | No published ports; data in the `mongo-data` volume.                    |

Compose file: `docker-compose.staging.yml` (project name `svit-staging`).

## Secrets (host only, never the repo)

- All secrets live in **`.env.staging` on the host** (matched by the `.env.*` gitignore rule). Never commit it, never paste values into issues/chat.
- Generate values on the host, e.g. `openssl rand -hex 32` for `JWT_SECRET` and `QR_SECRET` (each must be ≥32 characters — enforced by `server/src/config/env.js`).
- `docker-compose.staging.yml` also interpolates `${WEB_DOMAIN}` / `${API_DOMAIN}` from the same env file, so the runbook command passes `--env-file .env.staging`.

## Environment variables

Canonical list: `server/.env.example` (a unit test, `server/tests/unit/env.test.js`, fails if a variable the code reads is missing there). Required (no default): `MONGODB_URI`, `JWT_SECRET`, `QR_SECRET`. In compose, `MONGODB_URI`, `NODE_ENV`, `PORT`, and `CLIENT_URL` are set by the stack itself; everything else comes from `.env.staging`:

| Variable                        | Purpose                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `WEB_DOMAIN`, `API_DOMAIN`      | Public hostnames for Caddy TLS + `CLIENT_URL` + web build arg   |
| `JWT_SECRET`, `QR_SECRET`       | Session JWT and QR-token signing secrets (distinct, ≥32 chars)  |
| `JWT_EXPIRES_IN`                | Session lifetime (default `1d`)                                 |
| `CLOUDINARY_*`                  | Optional private photo storage (uploads fail closed when unset) |
| `ADMIN_*`                       | First-admin seeding via `npm --prefix server run seed`          |
| `AUTH_*_RATE_LIMIT_*`, `PASS_*` | Tunables with safe defaults; override only deliberately         |
| `LOG_LEVEL`                     | `info` recommended in staging                                   |

## Deploy steps

1. On the host: clone the repo, create `.env.staging` from `server/.env.example` + the domain variables above, and point both domains' DNS at the host.
2. Build and start:
   `docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build`
3. Caddy obtains certificates automatically once DNS resolves (check `docker compose logs caddy`).
4. Seed the first admin: `docker compose exec api npm run seed` (uses `ADMIN_*`), or the full demo dataset with `docker compose exec api npm run seed:demo` (UAT only — refuses production mode unless `ALLOW_DEMO_SEED=1`).
5. Run the smoke test (below). Rollback = `docker compose down` + redeploy the previous image tags; database rollback is via volume snapshots/backups taken by the operator (out of scope for this repo).

## Smoke test

```bash
SMOKE_API_URL=https://$API_DOMAIN/api/v1 SMOKE_WEB_URL=https://$WEB_DOMAIN npm run smoke
```

`scripts/smoke-test.mjs` checks, in order:

1. `GET {API}/health` → 200 with `database: "connected"`
2. `GET {API}/gate-passes` without a session → 401 (auth guard up)
3. `GET {WEB}/` → 200 serving the `SVIT Gate Pass` shell

It prints PASS/FAIL per check and exits non-zero on any failure. Defaults target local dev (`127.0.0.1:5000` / `5173`), so it also works against `npm run dev:server` + `npm run dev:client`.
