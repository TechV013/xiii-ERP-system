# Development progress log

## 2026-12-18 — Foundation

- Inspected `D:\13ERP system`: empty directory, no Git repository.
- Verified local runtimes: Python 3.13.14, Node 24.16.0, npm 12.2.3, Git 2.55.0, Docker CLI 29.9.3.
- Verified official Frappe v16 stable release `v16.67.0`.
- Confirmed Frappe v16 requires Python 3.14, MariaDB 11.8, Node 24, Redis 6+, Yarn 1.22+, pip 25.3+.
- Confirmed official Frappe Docker latest release `v5.0.0+f16`.
- Confirmed `pwd.yml` is disposable and cannot install custom apps.
- User selected Frappe v16 stable and WSL + Docker runtime strategy.
- Docker Desktop start requested.
- Git initialized on `main`.
- Created version, architecture, license, environment, and progress documentation.

## 2026-12-18 — Backend and client implementation

- Built Docker dev stack (`infra/compose.dev.yaml`) with MariaDB 11.8, Redis 6.2, and pinned `frappe/bench:v5.31.1`.
- Prepared host git mirrors in `.cache/git` for Frappe and git dependencies to avoid container GitHub connectivity failures.
- Bootstrapped bench sites `development.localhost` and `test.localhost` and installed `xiii_core` and `xiii_retail`.
- Implemented `xiii_core`: company/branch/identity DocTypes, permissions, entitlements, append-only audit events, session/dashboard APIs, and tests.
- Implemented `xiii_retail`: master data, purchasing, POS, ledger, pricing, stock-valuation service, transactional APIs, and tests.
- Implemented Next.js web client (`web/`) with login, scoped dashboard, POS, stock, TanStack Query, RHF+Zod, and Frappe cookie/CSRF handling.
- Implemented Expo mobile foundation (`mobile/`) with SecureStore session handling and shared backend API flows.

## 2026-12-18 — Verification

- Backend compile check passed.
- `bench --site test.localhost run-tests --app xiii_core`: 11 passed.
- `bench --site test.localhost run-tests --app xiii_retail`: 5 passed.
- Migrations passed on `development.localhost` and `test.localhost`.
- Web: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e` pass.
- Mobile: `npm run typecheck` and `npm run lint` pass.

## 2026-12-18 — Storage and deployment baseline

- Added `xiii_core.storage` S3-compatible presigned upload/download abstraction with company-scoped object keys and server-side audit logging.
- Added storage API endpoints: `xiii_core.api.get_upload_url` and `xiii_core.api.get_download_url`.
- Added production Compose baseline (`infra/compose.prod.yaml`) and production Nginx config (`infra/nginx.prod.conf`) for bench web, websocket, workers, scheduler, and Next.js.
- Added deployment environment template (`infra/.env.production.example`).
- Updated README, setup, testing, deployment, and env-var docs to reflect the real implementation and verification state.

## 2026-12-23 — Store/café counter MVP

- Scope narrowed to store + café/restaurant counter management: manage products, receive stock, scan/search at the counter, sell fast. Counter-only POS (no tables/KOT).
- Backend: barcode-aware product search (incl. barcode/category match + stock balance), `lookup_barcode` returns the full product row, `get_counter_context` (tax/default warehouse), `create_product`, `create_stock_in` (walk-in supplier), dashboard now reports today's sales, payment split, and low stock.
- Web: barcode-first counter (autofocus scan input, Enter-to-add via barcode lookup, refocus after add/checkout, qty +/−, editable rate, discount, tax/total/change, receipt with print), Items & stock-in tab, dashboard today's sales/low stock, counter is the default tab with the first branch preselected.
- Added `scripts/seed_counter_demo.py` (demo company/branch/warehouse + Cold Coffee, Masala Sandwich, Amul Milk with barcodes/stock).
- Verified: `xiii_retail` 6/6 (incl. new counter product/stock-in/barcode test), `xiii_core` 11/11; web typecheck/lint/test/build clean; live Playwright E2E 3/3; API smoke sold 2× Cold Coffee (stock 50→48) and idempotent replay did not double-charge.

## 2026-12-23 — Returns & day sales

- Tested the counter MVP end-to-end (backend 11+6, web typecheck/lint/unit/build/E2E) — all green before further work.
- Added counter returns: new **Returns** tab (pick a bill, see sold vs already-returned vs returnable qty, set return qty/reason/refund mode, refund total, recent returns list). Backend: `get_invoice_detail`, `get_returns_report`; dashboard now shows net today sales (gross − today's refunds).
- Verified live on demo data: returned 1× Cold Coffee against `XIII-POS-2026-00001` (`XIII-RET-2026-00001`, refund ₹149 UPI); stock restored 48→49 and returnable qty dropped 2→1. Retail tests now 7/7.

## 2026-12-23 — Cashier shift / day closing

- Counter now requires an open shift to sell (UI-enforced; API still accepts shift-less invoices for mobile/back-office compatibility). Shift bar shows opening cash, bills, cash sales, cash refunds, and expected cash; closing shows live short/over vs expected.
- Backend: fixed `open_pos_shift` (sets start time/status, returns existing open shift instead of erroring, blocks auditor writes), added `get_open_shift` / `get_shift_summary` with cash reconciliation (expected cash = opening + cash sales − cash refunds; non-cash sales don't touch the drawer).
- Verified: retail tests 8/8 (incl. open→sell cash+UPI→close reconciliation); web typecheck/lint/test/build/E2E clean; live demo smoke opened ₹500, sold 1× Cold Coffee cash, expected ₹649, closed cleanly.

## 2026-12-23 — Café order types & production image

- Order type on every counter bill: `Counter / Dine-in / Takeaway / Delivery` (+ optional order note, e.g. "less spicy"). New fields on XIII POS Invoice (generator + DocType JSON synced), controller validation, API copy-through, sales report + dashboard show type and today's sales by order type; receipt shows the type. Tables/KOT remain out of scope.
- Production image: `infra/Dockerfile.bench` builds pinned Frappe `version-16` with `xiii_core` + `xiii_retail` staged from this repo (official frappe_docker layered recipe); `XIII_BENCH_IMAGE=xiii-bench:local` plugs it into `infra/compose.prod.yaml`.

## Next

- Deploy `infra/compose.prod.yaml` with the built image + real secrets/TLS, create tenant site, migrate, smoke-test.
- Mobile parity for returns/shifts/order-type if the mobile app becomes a counter target.
