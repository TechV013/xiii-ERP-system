# Environment variables

Development values are examples only. Secrets must come from a local untracked `.env` or a secret manager.

## Dev/bootstrap (scripts + local stack)

| Variable | Required | Example | Purpose |
|---|---|---:|---|
| `XIII_SITE` | yes (dev) | `development.localhost` | Active Frappe site for local commands |
| `XIII_ADMIN_PASSWORD` | yes (dev) | local only | Administrator password for `scripts/bootstrap_bench.py` |
| `MARIADB_ROOT_PASSWORD` | yes | local only | MariaDB root password (used by compose and bootstrap) |
| `XIII_PYTHON_VERSION` | no | `3.14` | Python version for bench init |
| `XIII_NODE_VERSION` | no | `24` | Node version for bench init |
| `BACKEND_URL` | yes (web) | `http://127.0.0.1:8000` | Next.js server-side proxy target for `/api/*` |
| `EXPO_PUBLIC_API_URL` | yes (mobile) | `http://10.0.2.2:8000` | Mobile API base URL (reachable from device/emulator) |
| `E2E_LIVE` | no | `1` | Enable live Playwright login test against a running bench |
| `E2E_USER` | no | `Administrator` | Live E2E username |
| `E2E_PASSWORD` | no | local only | Live E2E password |

## Production Compose / runtime

| Variable | Required | Example | Purpose |
|---|---|---:|---|
| `XIII_BENCH_IMAGE` | yes | `ghcr.io/your-org/xiii-bench:latest` | Bench image containing Frappe + `xiii_core` + `xiii_retail` |
| `MARIADB_ROOT_PASSWORD` | yes | secret | MariaDB root password |
| `FRAPPE_SITE_NAME_HEADER` | no | `$host` | Host header used to resolve site |
| `GUNICORN_WORKERS` | no | `2` | Gunicorn worker count |
| `GUNICORN_THREADS` | no | `4` | Gunicorn thread count |
| `GUNICORN_TIMEOUT` | no | `120` | Gunicorn timeout seconds |
| `HTTP_PORT` | no | `8080` | Published HTTP port for the edge Nginx |

## S3-compatible object storage (Frappe site config or env)

Used by `xiii_core.storage` to generate presigned upload/download URLs.

| Variable | Required | Example | Purpose |
|---|---|---:|---|
| `S3_ENDPOINT_URL` | yes (when uploads enabled) | `https://s3.example.com` | S3-compatible endpoint |
| `S3_BUCKET` | yes (when uploads enabled) | `xiii-files` | Bucket name |
| `S3_ACCESS_KEY_ID` | yes (when uploads enabled) | — | Access key |
| `S3_SECRET_ACCESS_KEY` | yes (when uploads enabled) | — | Secret key |
| `S3_REGION` | no | `auto` | Region (provider-specific) |
| `S3_PRESIGN_EXPIRY` | no | `900` | Presigned URL TTL seconds (60-3600) |

Never commit real credentials. Store production values in a secret manager or an untracked env file (see `infra/.env.production.example`).