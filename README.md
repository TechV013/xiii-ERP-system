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

## Local development

Follow `docs/SETUP.md`. Do not use `pwd.yml`; it is a disposable demo and cannot install custom apps.

## License

XIII application code is proprietary. Third-party components and licenses are recorded in `docs/LICENSES.md`.
