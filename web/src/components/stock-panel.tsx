"use client";

import { ArrowDownLeft, ArrowUpRight, Boxes } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { IconTile, PageHeader } from "@/components/ui/tile";
import { useLedger, useProducts, useStock, useWarehouses } from "@/lib/queries";
import { money } from "@/lib/utils";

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
    <div className="space-y-6">
      <PageHeader
        icon={<Boxes strokeWidth={1.7} />}
        title="Stock ledger"
        description={`${company}${branch ? ` · ${branch}` : " · All branches"}`}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="animate-rise lg:col-span-1">
          <CardHeader>
            <div className="flex items-center gap-3">
              <IconTile tone="parchment" size="sm" aria-hidden="true">
                <Boxes strokeWidth={1.75} />
              </IconTile>
              <CardTitle>Stock balance</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="stock-product">Product</Label>
              <select
                id="stock-product"
                className="h-10 w-full appearance-none rounded-md border border-line bg-white/95 px-3 text-sm text-ink outline-none transition-all hover:border-parchment-3 focus:border-gold focus:ring-2 focus:ring-gold/25"
                value={product}
                onChange={(event) => setProduct(event.target.value)}
              >
                <option value="">All products</option>
                {products.data?.map((row) => (
                  <option key={row.name} value={row.name}>
                    {row.product_name} ({row.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 rounded-md border border-line/60 bg-paper-2 px-3 py-2">
              <p className="text-[11px] font-medium text-muted">Warehouse</p>
              <p className="mt-0.5 text-xs font-medium text-ink-2">
                {warehouses.data?.find((row) => row.name === warehouse)?.warehouse_name ?? "Loading…"}
              </p>
            </div>
            {product && stock.isPending ? (
              <TableSkeleton rows={1} cols={1} />
            ) : null}
            {stock.data ? (
              <div className="gold-wash rounded-md border border-gold/30 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-gold-deep">On hand</p>
                <p className="num mt-1 text-2xl font-semibold tracking-tight text-ink">{stock.data.balance}</p>
                <p className="num mt-1 text-xs text-ink-3">Avg rate: {money(stock.data.average_rate)}</p>
              </div>
            ) : null}
            {stock.isError ? <Notice tone="error">Could not load this balance.</Notice> : null}
          </CardContent>
        </Card>

        <Card className="animate-rise lg:col-span-2">
          <CardHeader>
            <CardTitle>Ledger history{label ? ` · ${label}` : ""}</CardTitle>
            <Badge tone="neutral">{ledger.data?.length ?? 0} entries</Badge>
          </CardHeader>
          <CardContent>
            {ledger.isPending ? (
              <TableSkeleton rows={5} cols={5} />
            ) : ledger.data?.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Qty</Th>
                    <Th>Balance</Th>
                    <Th>Rate</Th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.data.map((row) => {
                    const incoming = Number(row.quantity) > 0;
                    return (
                      <tr key={row.name} className="hover:bg-paper-2/60">
                        <Td className="text-ink-3">{row.posting_date}</Td>
                        <Td>
                          <Badge tone={incoming ? "sage" : "rust"}>
                            <ArrowDownLeft
                              aria-hidden="true"
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                            {incoming ? (
                              <ArrowDownLeft className="h-3 w-3" strokeWidth={1.75} />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
                            )}
                            {row.transaction_type}
                          </Badge>
                        </Td>
                        <Td
                          className={`num font-medium ${incoming ? "text-sage" : "text-rust"}`}
                        >
                          {incoming ? "+" : ""}
                          {row.quantity}
                        </Td>
                        <Td className="num font-medium text-ink">
                          {row.balance_quantity}
                        </Td>
                        <Td className="num text-ink-3">{row.valuation_rate}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon={<ArrowDownLeft strokeWidth={1.6} />}
                title="No movements recorded"
                description="Receive stock or record a sale to build the ledger."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}