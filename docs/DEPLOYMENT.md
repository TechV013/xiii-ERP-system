# Deployment

## Production topology

- Frappe bench services (gunicorn backend, websocket, workers, scheduler) behind Nginx, one Frappe site per tenant.
- MariaDB and Redis as managed services or dedicated containers with persistent volumes.
- Next.js web client served as a separate container with `BACKEND_URL` pointing at the internal Frappe service.
- S3-compatible object storage for user uploads (presigned PUT/GET via `xiii_core.storage`).
- TLS terminates at the edge (load balancer or Nginx). Web and API share a public origin so Frappe session cookies work without cross-site rules.

Reference files:
- `infra/compose.prod.yaml` — production baseline (bring your own bench image + secrets)
- `infra/nginx.prod.conf` — edge routing for `/api`, `/socket.io`, `/assets`, `/files`, and web
- `infra/.env.production.example` — required env template (do not commit real values)
- `web/Dockerfile` — Next.js production image

## Required runtime configuration

Set all variables in `docs/ENV_VARS.md` through a deployment secret manager. Never bake credentials into images. S3 credentials/endpoint must be available to bench services (site config or env) for upload/download URL APIs.

## Build and rollout

1. Build a bench image that includes pinned Frappe `version-16` plus `xiii_core` and `xiii_retail` from this repo (official `frappe_docker` layered recipe, local apps staged as git repos):
   ```powershell
   docker build -f infra/Dockerfile.bench -t xiii-bench:local .
   ```
   Then set `XIII_BENCH_IMAGE=xiii-bench:local` (or push `xiii-bench:local` to your registry and point `XIII_BENCH_IMAGE` at it).
2. Build the web image (`web/Dockerfile`).
3. Provision MariaDB/Redis/object storage and create the tenant site(s) (`bench new-site ...`, install `xiii_core` and `xiii_retail`, set admin/password/host config).
4. Run `bench --site <site> migrate` as a one-off job before switching traffic.
5. Bring up services (`docker compose --env-file ... -f infra/compose.prod.yaml up -d`).
6. Smoke-test: login, `xiii_core.api.get_session_context`, one POS flow, and (if enabled) an upload URL request.
7. Roll workers/scheduler separately from web processes. Keep database backups and a tested restore path before each release.

## S3-compatible object storage

- `xiii_core.storage` generates presigned PUT/GET URLs; object keys are server-generated and scoped to `sites/<site>/companies/<company>/...`.
- Configure `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (and optional region/expiry) via env or site config.
- The API enforces company access, write access, content-type allowlist, and max size before signing.

## GitHub Actions

`.github/workflows/ci.yml` runs on pushes/PRs to `main`:
- Web: typecheck, lint, unit tests, build, Playwright E2E (mocked session; live test is opt-in).
- Mobile: typecheck and lint.
- Backend: Docker dev stack bootstrap + `xiii_core`/`xiii_retail` tests.

A deploy workflow should trigger only after CI succeeds and require environment approval.

## Notes

- `infra/compose.dev.yaml` is for local development only (bind mounts, example passwords, direct ports).
- `infra/compose.prod.yaml` is a baseline; harden for your platform (TLS termination, managed DB/Redis, secrets, backups, monitoring, resource limits).
- `xiii_control` is intentionally not part of this deployment. It will be a separate site/app when built.