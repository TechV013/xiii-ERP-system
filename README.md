# XIII Platform

XIII Platform is a modular, multi-industry, subscription-based ERP and business-management SaaS built on Frappe.

## Scope

- `xiii_core`: required by every industry pack.
- `xiii_retail`: first complete industry pack.
- Future boundaries: `xiii_vault`, `xiii_mall`, `xiii_education`, `xiii_learning_adapter`.
- Platform administration: `xiii_control`, implemented as a separate real app/site when subscription operations are built.

## Tenancy

One customer tenant is one Frappe site with one isolated MariaDB database. There is no application-level `tenant_id` field.

## Current implementation status

- [x] Workspace inspection
- [x] Version research and pinning
- [x] Repository initialization
- [x] Docker/WSL bench foundation verified
- [x] `xiii_core` implemented and tested
- [x] `xiii_retail` implemented and tested
- [x] Web app connected to real APIs
- [x] Mobile foundation
- [x] Documentation and deployment baseline

See `docs/PROGRESS.md` for the implementation log.

## Vercel deployment (web only)

The Next.js app in `web/` is Vercel-ready; the Frappe backend deploys separately (see `docs/DEPLOYMENT.md`).

1. Import this repo in Vercel. Two supported setups: **(a)** Root Directory = `web` (Project Settings → General) — `web/vercel.json` applies; or **(b)** leave the repo root as Root Directory — the root `package.json` declares the same Next.js version (keep it in sync with `web/package.json`) so framework detection passes, and the root `vercel.json` installs/builds `web/` with output `web/.next`. Node 24 is pinned by `.nvmrc` in both. Do not mix stale dashboard overrides (e.g. an old Output Directory) with either setup; clear build-setting overrides first.
2. Set env var **`BACKEND_URL`** (Production + Preview) to the public HTTPS URL of the Frappe site, e.g. `https://pos.example.com` (no trailing slash), then deploy/redeploy — it is baked into the `/api/*` rewrites in `web/next.config.ts` at build time.
3. The Frappe site must be reachable over HTTPS from Vercel; login/session cookies flow through the same-origin `/api` proxy.

To connect a Docker backend to Vercel temporarily without a domain:

1. Start Docker Desktop and bring up the dev stack: `docker compose -f infra/compose.dev.yaml up -d`, then bootstrap the sites (`scripts/bootstrap_bench.py` / `docs/SETUP.md`) and serve `development.localhost` on port `8000`.
2. Expose it with a quick tunnel: `cloudflared tunnel --url http://127.0.0.1:8000` (download `cloudflared-windows-amd64.exe` from Cloudflare releases). Copy the `https://<name>.trycloudflare.com` URL it prints.
3. Set `BACKEND_URL` to that URL in Vercel and create a new deployment. Quick tunnel URLs are ephemeral — they change whenever `cloudflared` restarts, so update `BACKEND_URL` and redeploy accordingly.

Verify with `GET /api/status` (`configured: true`, `probeStatus: 200`) and log in with `Administrator` / `admin` (or the site's admin password).

Without `BACKEND_URL` the deployment still builds and loads, but API calls fail (proxy falls back to localhost), so login will not work.

> After changing Root Directory or build settings in the dashboard, do **not** use "Redeploy" on the failed deployment — it reuses that deployment's old settings snapshot (you'll see the stale install command in the log). Push a new commit or create a new deployment instead so current project settings apply. Verify before deploying: Root Directory = `web`, Install Command cleared or `npm ci`, Output Directory cleared.

## Local development

Follow `docs/SETUP.md`. Do not use `pwd.yml`; it is a disposable demo and cannot install custom apps.

## License

XIII application code is proprietary. Third-party components and licenses are recorded in `docs/LICENSES.md`.
