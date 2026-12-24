# API reference

All endpoints use Frappe sessions and CSRF. Web and mobile call the same APIs.

## Response shape

```json
{ "ok": true, "data": { } }
```

Errors are raised as standard Frappe exceptions with HTTP status codes.

## `xiii_core`

| Endpoint | Method | Purpose |
|---|---|---|
| `xiii_core.api.get_session_context` | GET | User, roles, companies, branches, feature flags |
| `xiii_core.api.get_companies` | GET | Companies visible to the user |
| `xiii_core.api.get_branches` | GET | Branches visible in a company |
| `xiii_core.api.get_features_for` | GET | Feature flags for a company |
| `xiii_core.api.get_dashboard_summary` | GET | Core counts for a company/branch |
| `xiii_core.api.list_core_docs` | GET | Allowlisted core DocType lists |
| `xiii_core.api.get_core_doc` | GET | Allowlisted core DocType read |
| `xiii_core.api.save_core_doc` | POST | Allowlisted core DocType upsert |
| `xiii_core.api.delete_core_doc` | POST | Allowlisted core DocType delete |
| `xiii_core.api.require_feature` | GET | Entitlement check |
| `xiii_core.api.get_upload_url` | POST | Presigned S3-compatible PUT URL (company-scoped key) |
| `xiii_core.api.get_download_url` | POST | Presigned S3-compatible GET URL (company-scoped key) |

## `xiii_retail`

| Endpoint | Method | Purpose |
|---|---|---|
| `xiii_retail.api.get_warehouses` | GET | Warehouses for a company/branch |
| `xiii_retail.api.get_products` | GET | Product search by name/SKU/category/barcode (includes stock balance) |
| `xiii_retail.api.lookup_barcode` | GET | Barcode to product/price (counter scan) |
| `xiii_retail.api.get_counter_context` | GET | Tax rate, default warehouse, payment modes for the counter |
| `xiii_retail.api.create_product` | POST | Create a sellable item (store product or cafe item) with optional barcode/category |
| `xiii_retail.api.create_stock_in` | POST | Receive stock (creates walk-in supplier if none given) |
| `xiii_retail.api.get_stock_balance` | GET | Current balance and average rate |
| `xiii_retail.api.get_stock_ledger` | GET | Immutable ledger history |
| `xiii_retail.api.get_dashboard` | GET | Retail counts |
| `xiii_retail.api.create_purchase_receipt` | POST | Submit a receipt; creates ledger entries |
| `xiii_retail.api.open_pos_shift` | POST | Open a cashier shift (returns existing open shift if any) |
| `xiii_retail.api.get_open_shift` | GET | Current cashier's open shift with day summary (expected cash) |
| `xiii_retail.api.get_shift_summary` | GET | Shift summary: sales, cash sales, refunds, expected cash |
| `xiii_retail.api.close_pos_shift` | POST | Close a shift and compute expected cash |
| `xiii_retail.api.create_pos_invoice` | POST | Submit a POS invoice; stock + payment |
| `xiii_retail.api.create_pos_return` | POST | Submit a return; restock + refund |
| `xiii_retail.api.get_invoice_detail` | GET | Invoice lines with already-returned / returnable quantities |
| `xiii_retail.api.get_returns_report` | GET | Submitted POS returns |
| `xiii_retail.api.get_sales_report` | GET | Submitted POS invoices |

## Idempotency

`create_purchase_receipt`, `create_pos_invoice`, and `create_pos_return` require an `idempotency_key`. Reusing a key returns the original document instead of creating a second stock or money movement.

## Server-side enforcement

Every endpoint checks:

1. Frappe session and CSRF.
2. Retail entitlement for the company.
3. Company access.
4. Branch access when a branch is supplied.
5. DocType permissions.
6. Audit event creation for mutations.
