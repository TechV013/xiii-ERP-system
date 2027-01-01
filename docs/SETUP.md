# Local setup

## Prerequisites

- Windows with Docker Desktop + WSL2 (`Ubuntu` distro installed).
- At least 20 GB free on the drive holding Docker's WSL data.
- Node 24 and npm (host tooling only; the bench image supplies its own runtime).

## 1. Start Docker

```powershell
& 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
docker info --format '{{.ServerVersion}}'
```

If Docker's WSL data lives on a nearly full drive, move it:

```powershell
Get-Process 'Docker Desktop' | Stop-Process -Force
wsl --shutdown
Move-Item 'C:\Users\<you>\AppData\Local\Docker\wsl' 'D:\Docker\wsl'
New-Item -ItemType Junction -Path 'C:\Users\<you>\AppData\Local\Docker\wsl' -Target 'D:\Docker\wsl'
```

Restart Docker Desktop after the move.

## 2. Start the backend stack

```powershell
docker compose -f infra/compose.dev.yaml up -d
```

Services: MariaDB 11.8, two Redis 6.2 instances, a one-shot volume-ownership init, and the pinned `frappe/bench:v5.31.1` container.

## 3. Bootstrap the bench and sites

```powershell
docker compose -f infra/compose.dev.yaml exec bench bash -c 'cd /workspace/xiii-platform && python scripts/bootstrap_bench.py'
```

The script is idempotent:

- initializes a bench from Frappe `version-16` with Python 3.14 and Node 24;
- configures MariaDB and Redis service names;
- symlinks `xiii_core` and `xiii_retail` into the bench;
- creates `development.localhost` and `test.localhost`;
- installs both apps and runs migrations on both sites.

`bench init` retries up to four times because GitHub access can be intermittent. If all attempts fail, check `git ls-remote https://github.com/frappe/frappe version-16` inside the container and rerun the script.

## 4. Start the Frappe web server

```powershell
docker compose -f infra/compose.dev.yaml exec bench bash -c 'cd /workspace/development/frappe-bench && bench --site development.localhost serve --port 8000 --noreload'
```

The admin password is `admin` unless `XIII_ADMIN_PASSWORD` was overridden. Add `127.0.0.1 development.localhost` to your hosts file if DNS does not resolve `.localhost`.

Seed a demo store/cafe counter (company, branch, warehouse, 3 items with barcodes and stock):

```powershell
docker compose -f infra/compose.dev.yaml exec bench bash -c 'cd /workspace/development/frappe-bench && env/bin/python /workspace/xiii-platform/scripts/seed_counter_demo.py'
```

Then open the web app, sign in as `Administrator`, and use the default **Counter / POS** tab: scan/type a barcode and press Enter (or tap an item), adjust qty/discount, take payment, and print the receipt. Add more items under **Items & stock in**.

To test as the cashier login (`cashier` / `13cashier`), assign an enabled company with the retail entitlement:

```powershell
docker compose -f infra/compose.dev.yaml exec bench bash -c 'cd /workspace/development/frappe-bench && bench --site development.localhost execute xiii_core.demo_users.ensure_demo_users'
```

This creates/assigns the demo company (`Demo Store & Cafe`), branch, warehouse, retail settings and cashier staff profile. On single-container Render deployments the same helper runs automatically on boot and during the site bake, so `cashier` already has a company assigned.

## 5. Web client

```powershell
cd web
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. `/api/method/*` is proxied to `BACKEND_URL`, so browser cookies stay same-origin.

## 6. Mobile client

```powershell
cd mobile
npm install
cp .env.example .env
npx expo install --fix
npm run start
```

`EXPO_PUBLIC_API_URL` must be reachable from the device. Use `http://10.0.2.2:8000` for the Android emulator and your LAN IP for a physical device (or an HTTPS tunnel for iOS). The app stores the Frappe session ID and CSRF token in `expo-secure-store` and sends them with every API call.

## Useful commands

```powershell
docker compose -f infra/compose.dev.yaml ps
docker compose -f infra/compose.dev.yaml logs -f bench
docker compose -f infra/compose.dev.yaml down
```

`down` preserves named volumes; add `-v` only when you intentionally want to destroy local databases.
