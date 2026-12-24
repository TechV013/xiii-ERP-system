# DocType reference

Generated schema source files:

- `scripts/generate_core_doctypes.py`
- `scripts/generate_retail_doctypes.py`

## `xiii_core`

| DocType | Purpose | Key rules |
|---|---|---|
| XIII Company | Tenant company/currency | Creates XIII Business Settings after insert; Tenant Owner only |
| XIII Branch | Operating branch | Unique branch code per company; one default branch |
| XIII Department | Org unit | Parent must be in the same company |
| XIII Location | Physical place | Branch/address must match company |
| XIII Party | Customer/supplier/employee | Unique name per company and party type |
| XIII Contact | Party contact | Email validation; company consistency |
| XIII Address | Company address | Country and city required |
| XIII Staff Profile | User-to-company/branch mapping | Unique user; branch scope or all-branch flag |
| XIII Business Settings | Company settings and feature flags | JSON flags; core always enabled |
| XIII Audit Event | Append-only audit log | Update, cancel, and delete rejected |

## `xiii_retail`

| DocType | Purpose | Key rules |
|---|---|---|
| XIII Retail Settings | Stock and tax settings | Precision 1–9; default warehouse in company |
| XIII UOM / UOM Conversion | Units | Unique names and short names |
| XIII Item Category / Product | Catalog | Unique SKU per company; unique barcodes |
| XIII Barcode | Child table | Barcode lookup scoped to company |
| XIII Price List / Item | Pricing | Product must belong to price-list company |
| XIII Warehouse | Stock place | Unique code per company; one default per branch |
| XIII Stock Ledger Entry | Source of truth | Immutable; idempotency key; moving-average valuation |
| XIII Stock Reversal | Controlled correction | Manager role required; one reversal per entry |
| XIII Purchase Order / Item | Purchasing intent | Partial receipt tracking |
| XIII Purchase Receipt / Item | Goods received | Creates ledger entries; prevents over-receipt |
| XIII POS Shift | Cashier shift | One open shift per cashier/branch |
| XIII POS Invoice / Item | Sale | Stock deduction + payment; full payment required |
| XIII Payment | Money movement | Negative amounts only for refunds |
| XIII POS Return / Item | Return | Cannot exceed sold quantity; restock + refund |

## Stock ledger invariants

- Balance is derived from ledger rows, never stored elsewhere.
- Submitted ledger rows cannot be edited or deleted.
- Corrections always create a new reversal entry.
- Concurrent movements are serialized by a MariaDB advisory lock keyed on product + warehouse.
- Negative stock is blocked unless explicitly enabled or a manager override is active.
