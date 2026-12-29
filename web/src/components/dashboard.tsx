"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  LayoutDashboard,
  Package,
  ReceiptText,
  TriangleAlert,
} from "lucide-react";
import { useDashboard, useLedger, useSales } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { PageHeader, StatTile } from "@/components/ui/tile";

type BreakdownRow = { label: string; total: number; invoices: number };

function BreakdownBars({ title, rows }: { title: string; rows: BreakdownRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const palette = ["bg-gold", "bg-ink", "bg-sage", "bg-rust", "bg-parchment-3"];

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">{title}</p>
      {rows.length ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex h-2 overflow-hidden rounded-full bg-paper-2">
            {rows.map((row, index) => (
              <div
                key={row.label}
                className={`${palette[index % palette.length]} h-full transition-all duration-500 ease-[var(--ease-spring)]`}
                style={{ width: `${total > 0 ? Math.max((row.total / total) * 100, 2) : 0}%` }}
                title={`${row.label}: ${money(row.total)}`}
              />
            ))}
          </div>
          {rows.map((row, index) => (
            <div key={row.label} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-ink-3">
                <span className={`h-2 w-2 rounded-full ${palette[index % palette.length]}`} />
                {row.label}
                <span className="text-muted">· {row.invoices}</span>
              </span>
              <span className="num font-medium text-ink">{money(row.total)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2.5 text-xs text-muted">No sales recorded today.</p>
      )}
    </div>
  );
}

export function Dashboard({ company, branch }: { company: string; branch?: string }) {
  const dashboard = useDashboard(company, branch);
  const sales = useSales(company, branch);
  const ledger = useLedger(company);

  const netSales = dashboard.data
    ? (dashboard.data.today_sales_total ?? 0) - (dashboard.data.today_refund_total ?? 0)
    : undefined;
  const paymentRows: BreakdownRow[] = (dashboard.data?.sales_by_payment_mode ?? []).map((row) => ({
    label: row.payment_mode ?? "Other",
    total: row.total,
    invoices: row.invoices,
  }));
  const orderRows: BreakdownRow[] = (dashboard.data?.sales_by_order_type ?? []).map((row) => ({
    label: row.order_type ?? "Counter",
    total: row.total,
    invoices: row.invoices,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<LayoutDashboard strokeWidth={1.7} />}
        title="Overview"
        description={`${company}${branch ? ` · ${branch}` : " · All branches"}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Today's sales (net)"
          value={dashboard.isPending ? "—" : money(netSales ?? 0)}
          icon={<IndianRupee strokeWidth={1.7} />}
          tone="gold"
          hint="Invoices minus refunds"
        />
        <StatTile
          label="Bills today"
          value={dashboard.isPending ? "—" : (dashboard.data?.today_invoices ?? 0)}
          icon={<ReceiptText strokeWidth={1.7} />}
          tone="ink"
        />
        <StatTile
          label="Items"
          value={dashboard.isPending ? "—" : (dashboard.data?.products ?? 0)}
          icon={<Package strokeWidth={1.7} />}
          tone="parchment"
        />
        <StatTile
          label="Low stock (≤5)"
          value={dashboard.isPending ? "—" : (dashboard.data?.low_stock?.length ?? 0)}
          icon={<TriangleAlert strokeWidth={1.7} />}
          tone="rust"
          hint={dashboard.data?.low_stock?.length ? dashboard.data.low_stock.map((r) => r.product_name).join(", ") : "All healthy"}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>Today&apos;s mix</CardTitle>
            <Badge tone="gold">Live</Badge>
          </CardHeader>
          <CardContent className="grid gap-6 py-5 sm:grid-cols-2">
            <BreakdownBars title="By payment mode" rows={paymentRows} />
            <BreakdownBars title="By order type" rows={orderRows} />
          </CardContent>
        </Card>

        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>Stock watch</CardTitle>
            <Badge tone={dashboard.data?.low_stock?.length ? "rust" : "sage"}>
              {dashboard.data?.low_stock?.length ? "Needs attention" : "Healthy"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 py-5">
            {dashboard.isPending ? (
              <TableSkeleton rows={3} cols={2} />
            ) : dashboard.data?.low_stock?.length ? (
              dashboard.data.low_stock.map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between rounded-[10px] border border-rust/20 bg-rust/[0.04] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{row.product_name}</p>
                    <p className="text-[11px] text-muted">{row.sku}</p>
                  </div>
                  <Badge tone="rust">{row.balance} left</Badge>
                </div>
              ))
            ) : (
              <EmptyState
                icon={<Package strokeWidth={1.6} />}
                title="No low-stock items"
                description="Every tracked item has more than 5 units on hand."
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>Recent sales</CardTitle>
            <Badge>{sales.data?.length ?? 0} bills</Badge>
          </CardHeader>
          <CardContent>
            {sales.isPending ? (
              <TableSkeleton rows={5} cols={5} />
            ) : sales.data?.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Amount</Th>
                    <Th>Paid by</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {sales.data.slice(0, 8).map((row) => (
                    <tr key={row.name} className="hover:bg-paper-2/60">
                      <Td className="font-medium text-ink">{row.name}</Td>
                      <Td>{row.posting_date}</Td>
                      <Td>{row.order_type ?? "Counter"}</Td>
                      <Td className="num font-medium text-ink">{money(row.grand_total)}</Td>
                      <Td>{row.payment_mode ?? "—"}</Td>
                      <Td>
                        <Badge tone={row.status === "Submitted" ? "sage" : "neutral"}>{row.status}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon={<ReceiptText strokeWidth={1.6} />}
                title="No bills yet"
                description="Open a shift and record your first counter sale to see it here."
              />
            )}
          </CardContent>
        </Card>

        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>Recent stock movements</CardTitle>
            <Badge>{ledger.data?.length ?? 0} entries</Badge>
          </CardHeader>
          <CardContent>
            {ledger.isPending ? (
              <TableSkeleton rows={5} cols={4} />
            ) : ledger.data?.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Product</Th>
                    <Th>Type</Th>
                    <Th>Qty</Th>
                    <Th>Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.data.slice(0, 8).map((row) => {
                    const incoming = Number(row.quantity) > 0;
                    return (
                      <tr key={row.name} className="hover:bg-paper-2/60">
                        <Td className="font-medium text-ink">{row.product}</Td>
                        <Td>
                          <Badge tone={incoming ? "sage" : "rust"}>
                            {incoming ? (
                              <ArrowDownLeft className="h-3 w-3" strokeWidth={1.75} />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
                            )}
                            {row.transaction_type}
                          </Badge>
                        </Td>
                        <Td className={`num font-medium ${incoming ? "text-sage" : "text-rust"}`}>
                          {incoming ? "+" : ""}
                          {row.quantity}
                        </Td>
                        <Td className="num">{row.balance_quantity}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon={<ArrowDownLeft strokeWidth={1.6} />}
                title="No stock movements"
                description="Receive stock or record a sale to build the ledger."
              />
            )}
            {dashboard.data?.low_stock?.length ? (
              <Notice tone="warning" className="mt-4">
                Running low: {dashboard.data.low_stock.map((row) => `${row.product_name} (${row.balance})`).join(", ")}
              </Notice>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
