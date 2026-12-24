# Role permission matrix

| Capability | Tenant Owner | Company Admin | Store Manager | Cashier | Stock Manager | Purchase Manager | Auditor |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| View assigned company | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| View all companies on site | Yes | No | No | No | No | No | Yes |
| Manage companies | Yes | No | No | No | No | No | No |
| Manage branches/departments | Yes | Yes | No | No | No | No | No |
| Manage staff profiles | Yes | Yes | No | No | No | No | No |
| Manage products/prices | Yes | Yes | No | No | No | No | No |
| Manage warehouses/stock | Yes | Yes | Yes | No | Yes | No | No |
| Reverse stock | Yes | Yes | Yes | No | No | No | No |
| Create purchase orders | Yes | Yes | No | No | No | Yes | No |
| Receive purchases | Yes | Yes | No | No | Yes | Yes | No |
| Open/close own POS shift | Yes | Yes | Yes | Yes | No | No | No |
| Create POS invoice | Yes | Yes | Yes | Yes | No | No | No |
| Create POS return | Yes | Yes | Yes | Yes | No | No | No |
| Read reports | Yes | Yes | Yes | No | Yes | Yes | Yes |
| Write data | Yes | Yes | Yes | Yes | Yes | Yes | No |
| Read audit events | Yes | Yes | No | No | No | No | Yes |

All permissions are enforced in Python. Frontend role checks only hide or show UI controls.
