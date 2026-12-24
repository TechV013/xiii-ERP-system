export type SessionContext = {
  user: string;
  roles: string[];
  read_only: boolean;
  companies: string[];
  branches: Record<string, string[]>;
  features: Record<string, Record<string, boolean>>;
  default_company: string | null;
};

export type ApiResult<T> = { ok: true; data: T };

export type Product = {
  name: string;
  product_name: string;
  sku: string;
  base_uom: string;
  standard_rate: number;
  category: string | null;
  track_inventory: number;
  taxable?: number;
  barcode?: string | null;
  stock_balance?: number;
};

export type CounterContext = {
  tax_rate: number;
  default_warehouse: string | null;
  warehouses: { name: string; warehouse_name: string; branch: string }[];
  payment_modes: string[];
};

export type BarcodeLookup = {
  found: boolean;
  product?: Product | string;
  price?: number;
};

export type StockBalance = {
  product: string;
  warehouse: string;
  balance: number;
  average_rate: number;
};

export type LedgerRow = {
  name: string;
  product: string;
  warehouse: string;
  quantity: number;
  balance_quantity: number;
  valuation_rate: number;
  transaction_type: string;
  posting_date: string;
};

export type Dashboard = {
  products: number;
  stock_entries: number;
  pos_invoices: number;
  purchase_receipts: number;
  today_sales_total?: number;
  today_refund_total?: number;
  today_invoices?: number;
  sales_by_payment_mode?: { payment_mode: string | null; total: number; invoices: number }[];
  sales_by_order_type?: { order_type: string | null; total: number; invoices: number }[];
  low_stock?: { name: string; product_name: string; sku: string; balance: number }[];
};

export type SalesRow = {
  name: string;
  posting_date: string;
  customer: string | null;
  grand_total: number;
  paid_amount: number;
  payment_mode?: string | null;
  order_type?: string | null;
  status: string;
};

export type InvoiceLine = {
  name: string;
  product: string;
  product_name: string | null;
  qty: number;
  rate: number;
  amount: number;
  already_returned: number;
  returnable_qty: number;
};

export type InvoiceDetail = {
  invoice: {
    name: string;
    posting_date: string;
    customer: string | null;
    grand_total: number;
    paid_amount: number;
    payment_mode: string | null;
    status: string;
    warehouse: string;
    branch: string;
  };
  items: InvoiceLine[];
};

export type ReturnRow = {
  name: string;
  invoice: string;
  return_date: string;
  refund_amount: number;
  refund_mode: string | null;
  reason: string | null;
  status: string;
};

export type PosShift = {
  name: string;
  company: string;
  branch: string;
  cashier: string;
  start_time: string;
  end_time: string | null;
  opening_amount: number;
  closing_amount: number;
  expected_amount: number;
  status: string;
  invoices: number;
  sales_total: number;
  cash_sales: number;
  returns_count: number;
  refund_total: number;
  cash_refunds: number;
  expected_cash: number;
};

export type CartLine = {
  product: string;
  product_name: string;
  qty: number;
  rate: number;
};
