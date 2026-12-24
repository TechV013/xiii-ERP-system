# Entity relationships

## Core

```mermaid
erDiagram
    XIIICompany ||--o{ XIIIBranch : has
    XIIICompany ||--o{ XIIDepartment : has
    XIIICompany ||--o{ XIIIStaffProfile : employs
    XIIICompany ||--o{ XIIIBusinessSettings : configures
    XIIIBranch ||--o{ XIIILocation : contains
    XIIIParty ||--o{ XIIIContact : contacts
    XIIIParty ||--o{ XIIIAddress : addresses
    XIIICompany ||--o{ XIIIAuditEvent : records
```

## Retail

```mermaid
erDiagram
    XIIICompany ||--o{ XIIIProduct : owns
    XIIIProduct ||--o{ XIIIStockLedgerEntry : moves
    XIIIWarehouse ||--o{ XIIIStockLedgerEntry : holds
    XIIIPurchaseOrder ||--o{ XIIIPurchaseOrderItem : contains
    XIIIPurchaseOrder ||--o{ XIIIPurchaseReceipt : received_by
    XIIIPurchaseReceipt ||--o{ XIIIPurchaseReceiptItem : contains
    XIIIPOSShift ||--o{ XIIIPOSInvoice : covers
    XIIIPOSInvoice ||--o{ XIIIPOSInvoiceItem : contains
    XIIIPOSInvoice ||--o{ XIIIPayment : paid_by
    XIIIPOSInvoice ||--o{ XIIIPOSReturn : returned_by
    XIIIPOSReturn ||--o{ XIIIPOSReturnItem : contains
    XIIIStockLedgerEntry ||--o| XIIIStockLedgerEntry : reversed_by
```

The ledger is the only quantity source. Orders, invoices, and receipts are vouchers that create ledger rows.
