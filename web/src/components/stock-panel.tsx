"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, Td, Th } from "@/components/ui/table";
import { useLedger, useProducts, useStock, useWarehouses } from "@/lib/queries";

export function StockPanel({ company, branch }: { company: string; branch: string }) {
  const [product, setProduct] = useState("");
  const warehouses = useWarehouses(company, branch);
  const warehouse = warehouses.data?.[0]?.name ?? "";
  const products = useProducts(company, "", true);
  const stock = useStock(company, branch, warehouse, product);
  const ledger = useLedger(company, product || undefined);
  const label = useMemo(
    () => products.data?.find((row) => row.name === product)?.product_name ?? product,
    [products.data, product],
  );

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader><CardTitle>Stock balance</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="stock-product">Product</Label>
            <select
              id="stock-product"
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={product}
              onChange={(event) => setProduct(event.target.value)}
            >
              <option value="">Select a product</option>
              {products.data?.map((row) => (
                <option key={row.name} value={row.name}>{row.product_name} ({row.sku})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Warehouse</Label>
            <p className="text-sm text-slate-700">
              {warehouses.data?.find((row) => row.name === warehouse)?.warehouse_name ?? "Loading…"}
            </p>
          </div>
          {product && stock.isPending && <p className="text-sm text-slate-500">Loading balance…</p>}
          {stock.data && (
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">On hand</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stock.data.balance}</p>
              <p className="mt-1 text-xs text-slate-500">Average rate: {stock.data.average_rate}</p>
            </div>
          )}
          {stock.isError && <p className="text-sm text-rose-600">Could not load this balance.</p>}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Ledger history{label ? ` · ${label}` : ""}</CardTitle>
        </CardHeader>
        <CardContent>
          {ledger.isPending ? (
            <p className="text-sm text-slate-500">Loading ledger…</p>
          ) : ledger.data?.length ? (
            <Table>
              <thead><tr><Th>Date</Th><Th>Type</Th><Th>Qty</Th><Th>Balance</Th><Th>Rate</Th></tr></thead>
              <tbody>
                {ledger.data.map((row) => (
                  <tr key={row.name}>
                    <Td>{row.posting_date}</Td>
                    <Td>{row.transaction_type}</Td>
                    <Td>{row.quantity}</Td>
                    <Td className="font-medium">{row.balance_quantity}</Td>
                    <Td>{row.valuation_rate}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">No movements recorded.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
