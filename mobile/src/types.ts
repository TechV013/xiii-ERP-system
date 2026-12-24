export type SessionContext = {
  user: string;
  roles: string[];
  read_only: boolean;
  companies: string[];
  branches: Record<string, string[]>;
  features: Record<string, Record<string, boolean>>;
  default_company: string | null;
};

export type Product = {
  name: string;
  product_name: string;
  sku: string;
  standard_rate: number;
  track_inventory: number;
};

export type Warehouse = { name: string; warehouse_name: string; branch: string };

export type Dashboard = {
  products: number;
  stock_entries: number;
  pos_invoices: number;
  purchase_receipts: number;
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
  quantity: number;
  balance_quantity: number;
  transaction_type: string;
  posting_date: string;
};

export type CartLine = {
  product: string;
  product_name: string;
  qty: number;
  rate: number;
};
