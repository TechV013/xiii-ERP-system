import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { logout, method } from "./api";
import type { Dashboard, LedgerRow, Product, SessionContext, StockBalance, Warehouse } from "./types";

export type PosInvoicePayload = {
  company: string;
  branch: string;
  warehouse: string;
  items: { product: string; qty: number; rate: number }[];
  paid_amount: number;
  payment_mode: string;
  idempotency_key: string;
};

export const useSession = () =>
  useQuery<SessionContext>({
    queryKey: ["session"],
    queryFn: () => method<SessionContext>("xiii_core.api.get_session_context"),
    retry: false,
  });

export const useLogout = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => client.clear(),
  });
};

export const useWarehouses = (company: string, branch: string) =>
  useQuery<Warehouse[]>({
    queryKey: ["warehouses", company, branch],
    queryFn: () => method<Warehouse[]>("xiii_retail.api.get_warehouses", { company, branch }),
    enabled: Boolean(company && branch),
  });

export const useProducts = (company: string) =>
  useQuery<Product[]>({
    queryKey: ["products", company],
    queryFn: () => method<Product[]>("xiii_retail.api.get_products", { company, limit: 100 }),
    enabled: Boolean(company),
  });

export const useDashboard = (company: string, branch: string) =>
  useQuery<Dashboard>({
    queryKey: ["dashboard", company, branch],
    queryFn: () => method<Dashboard>("xiii_retail.api.get_dashboard", { company, branch }),
    enabled: Boolean(company && branch),
  });

export const useStock = (company: string, branch: string, warehouse: string, product: string) =>
  useQuery<StockBalance>({
    queryKey: ["stock", company, branch, warehouse, product],
    queryFn: () =>
      method<StockBalance>("xiii_retail.api.get_stock_balance", { company, branch, warehouse, product }),
    enabled: Boolean(company && branch && warehouse && product),
  });

export const useLedger = (company: string, product: string) =>
  useQuery<LedgerRow[]>({
    queryKey: ["ledger", company, product],
    queryFn: () =>
      method<LedgerRow[]>("xiii_retail.api.get_stock_ledger", {
        company,
        ...(product ? { product } : {}),
        limit: 30,
      }),
    enabled: Boolean(company),
  });

export const useCreateInvoice = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: PosInvoicePayload) =>
      method<{ name: string }>("xiii_retail.api.create_pos_invoice", payload),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["ledger"] }),
        client.invalidateQueries({ queryKey: ["stock"] }),
      ]);
    },
  });
};
