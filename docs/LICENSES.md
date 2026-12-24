# Dependency and license inventory

## XIII code

Application code in this repository is proprietary. No GPL/AGPL source is copied into XIII apps.

| Component | License | Use |
|---|---|---|
| Frappe Framework `v16.67.0` | MIT | Foundation, installed dependency |
| frappe_docker `v5.0.0+f16` | MIT | Container reference and tooling |
| Next.js `16.5.3` | MIT | Web application |
| Expo `58.1.4` | MIT | Mobile application |
| MariaDB `11.8` | GPL-2.0 (server) | Database service, not linked into proprietary code |
| Redis `6.2-alpine` | BSD-3-Clause / RSALv2+SSPL variants by image | Cache/queue service |
| Nginx | BSD-2-Clause | Reverse proxy |
| ERPNext | GPL-3.0 | Research reference only; not installed |
| Odoo | LGPL-3.0 | Research reference only; not installed |
| Frappe LMS | AGPL-3.0 | Research reference only; not installed |
| Frappe Education | GPLv3 | Research reference only; not installed |

## Compliance rules

1. Reference projects may be read for behavior and architecture only.
2. No source files, DocType JSON, reports, or UI code are copied from GPL/AGPL projects into XIII apps.
3. Any future dependency addition must be recorded here before merge.
4. Container images and installed packages must be pinned and audited before release.
