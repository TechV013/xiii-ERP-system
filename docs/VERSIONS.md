# Pinned versions

Verified from official Frappe documentation, GitHub release APIs, and package registries.

| Component | Version | Constraint / note |
|---|---:|---|
| Frappe | `v16.67.0` | Stable release on `version-16`, published 2026-12-17 |
| Python | `3.14.x` | Frappe v16 requires `>=3.14,<3.15` |
| MariaDB | `11.8` | Frappe v16 requirement |
| Redis / Valkey | `6.2-alpine` | Frappe v16 requires 6+ |
| Node.js | `24.x` | Frappe v16 requirement; compatible with Expo 58 |
| Yarn | `1.22+` | Frappe v16 requirement |
| pip | `25.3+` | Frappe v16 requirement |
| frappe_docker | `v5.0.0+f16` | Security update; update compose files and images together |
| Next.js | `16.5.3` | Requires Node `>=20.9.0` |
| Expo | `58.1.4` | Supports Node 24 |
| React | pinned by Next/Expo resolution | Final exact versions recorded in lockfiles |

ERPNext, Odoo, Frappe LMS, and Frappe Education are research references only. They are not dependencies of XIII Platform.

## Verification sources

- `https://docs.frappe.io/framework/user/en/installation`
- `https://api.github.com/repos/frappe/frappe/releases/latest`
- `https://raw.githubusercontent.com/frappe/frappe/version-16/pyproject.toml`
- `https://api.github.com/repos/frappe/frappe_docker/releases/latest`
- `https://registry.npmjs.org/next/latest`
- `https://registry.npmjs.org/expo/latest`
