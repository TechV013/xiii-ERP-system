# Architecture

## Foundation

XIII Platform uses Frappe Framework as its foundation. ERPNext, Odoo, LMS, and Education are read-only research references; no source is copied into XIII apps.

The initial architecture is a modular monolith:

```text
Frappe site (one tenant)
  └── xiii_core          required by all packs
        └── xiii_retail  first industry pack
              └── future packs: vault, mall, education
```

`xiii_control` is a separate platform-administration app/site and will only be created with real subscription, onboarding, and control-plane functionality.

## Tenancy and isolation

- One customer tenant = one Frappe site.
- One site = one isolated MariaDB database.
- No `tenant_id` columns are added to business DocTypes.
- Cross-site access is prevented by Frappe site boundaries.
- Within a site, company and branch access is enforced server-side.

## Security model

- Authentication and sessions are provided by Frappe.
- Nginx proxies the web app and Frappe APIs through the same origin.
- Mobile uses the same authenticated APIs.
- All permissions, company/branch scoping, and entitlements are enforced in Python.
- Frontend checks are UX only and never authoritative.

## Transaction model

- MariaDB is the primary and only transaction database.
- Stock Ledger Entry is the source of truth for inventory.
- Submitted ledger rows are immutable.
- Corrections are explicit reversals, not edits.
- Negative stock is blocked by default.
- Manager override is available only when explicitly enabled.
- Custom transactional APIs are idempotent where they can create money or stock movements.

## API conventions

- Frappe REST APIs are used for standard DocType CRUD.
- Custom whitelisted endpoints live under each app's `api.py`.
- All custom endpoints return `{ ok: true, data: ... }` or `{ ok: false, error: ... }`.
- Every mutating endpoint records an `XIII Audit Event`.

## Expansion boundaries

| Area | Boundary |
|---|---|
| `xiii_vault` | Secure document/asset custody; depends only on `xiii_core` |
| `xiii_mall` | Multi-vendor commerce; depends on `xiii_core` and retail contracts |
| `xiii_education` | Institute operations; depends only on `xiii_core` |
| `xiii_learning_adapter` | LMS integration contract; never copies LMS source |
| `xiii_control` | Separate platform site for subscriptions, plans, and tenant lifecycle |
