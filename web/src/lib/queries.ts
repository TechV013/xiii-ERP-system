"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { logout, method } from "./api";
import type {
  CounterContext,
  Dashboard,
  InvoiceDetail,
  LedgerRow,
  PosShift,
  Product,
  ReturnRow,
  SalesRow,
  SessionContext,
  StockBalance,
} from "./types";

const keys = {
  session: ["session"] as const,
  products: (company: string, search: string) => ["products", company, search] as const,
  dashboard: (company: string, branch?: string) => ["dashboard", company, branch] as const,
  stock: (company: string, branch: string, warehouse: string, product: string) =>
    ["stock", company, branch, warehouse, product] as const,
  ledger: (company: string, product?: string) => ["ledger", company, product] as const,
  sales: (company: string, branch?: string) => ["sales", company, branch] as const,
  branches: (company: string) => ["branches", company] as const,
  warehouses: (company: string, branch?: string) => ["warehouses", company, branch] as const,
  counter: (company: string, branch?: string) => ["counter", company, branch] as const,
  invoiceDetail: (company: string, branch: string, invoice: string) =>
    ["invoice-detail", company, branch, invoice] as const,
  returns: (company: string, branch?: string) => ["returns", company, branch] as const,
  shift: (company: string, branch: string) => ["shift", company, branch] as const,
};

export const useSession = () =>
  useQuery<SessionContext>({
    queryKey: keys.session,
    queryFn: () => method<SessionContext>("xiii_core.api.get_session_context", {}, 3_000),
    retry: false,
  });

export const useLogout = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      client.clear();
      window.location.reload();
    },
  });
};

export const useProducts = (company: string, search: string, enabled: boolean) =>
  useQuery<Product[]>({
    queryKey: keys.products(company, search),
    queryFn: () => method<Product[]>("xiii_retail.api.get_products", { company, search, limit: 50 }),
    enabled: enabled && Boolean(company),
  });

export const useDashboard = (company: string, branch?: string) =>
  useQuery<Dashboard>({
    queryKey: keys.dashboard(company, branch),
    queryFn: () =>
      method<Dashboard>("xiii_retail.api.get_dashboard", {
        company,
        ...(branch ? { branch } : {}),
      }),
    enabled: Boolean(company),
  });

export const useStock = (
  company: string,
  branch: string,
  warehouse: string,
  product?: string,
) =>
  useQuery<StockBalance>({
    queryKey: keys.stock(company, branch, warehouse, product ?? ""),
    queryFn: () =>
      method<StockBalance>("xiii_retail.api.get_stock_balance", {
        company,
        branch,
        warehouse,
        product,
      }),
    enabled: Boolean(company && branch && warehouse && product),
  });

export const useLedger = (company: string, product?: string) =>
  useQuery<LedgerRow[]>({
    queryKey: keys.ledger(company, product),
    queryFn: () =>
      method<LedgerRow[]>("xiii_retail.api.get_stock_ledger", {
        company,
        ...(product ? { product } : {}),
        limit: 50,
      }),
    enabled: Boolean(company),
  });

export const useSales = (company: string, branch?: string) =>
  useQuery<SalesRow[]>({
    queryKey: keys.sales(company, branch),
    queryFn: () =>
      method<SalesRow[]>("xiii_retail.api.get_sales_report", {
        company,
        ...(branch ? { branch } : {}),
      }),
    enabled: Boolean(company),
  });

export const useBranches = (company: string) =>
  useQuery<string[]>({
    queryKey: keys.branches(company),
    queryFn: async () => {
      const branches = await method<Array<{ name: string }>>("xiii_core.api.get_branches", { company });
      return branches.map((row) => row.name);
    },
    enabled: Boolean(company),
  });

export type Warehouse = { name: string; warehouse_name: string; branch: string };

export const useWarehouses = (company: string, branch?: string) =>
  useQuery<Warehouse[]>({
    queryKey: keys.warehouses(company, branch),
    queryFn: () =>
      method<Warehouse[]>("xiii_retail.api.get_warehouses", {
        company,
        ...(branch ? { branch } : {}),
      }),
    enabled: Boolean(company),
  });

export const useCounterContext = (company: string, branch?: string) =>
  useQuery<CounterContext>({
    queryKey: keys.counter(company, branch),
    queryFn: () =>
      method<CounterContext>("xiii_retail.api.get_counter_context", {
        company,
        ...(branch ? { branch } : {}),
      }),
    enabled: Boolean(company),
  });

export const useInvoiceDetail = (company: string, branch: string, invoice: string) =>
  useQuery<InvoiceDetail>({
    queryKey: keys.invoiceDetail(company, branch, invoice),
    queryFn: () =>
      method<InvoiceDetail>("xiii_retail.api.get_invoice_detail", { company, branch, invoice }),
    enabled: Boolean(company && branch && invoice),
  });

export const useReturns = (company: string, branch?: string) =>
  useQuery<ReturnRow[]>({
    queryKey: keys.returns(company, branch),
    queryFn: () =>
      method<ReturnRow[]>("xiii_retail.api.get_returns_report", {
        company,
        ...(branch ? { branch } : {}),
      }),
    enabled: Boolean(company),
  });

export const useOpenShift = (company: string, branch: string) =>
  useQuery<{ shift: PosShift | null }>({
    queryKey: keys.shift(company, branch),
    queryFn: () => method<{ shift: PosShift | null }>("xiii_retail.api.get_open_shift", { company, branch }),
    enabled: Boolean(company && branch),
  });

export const useInvalidate = () => useQueryClient();
