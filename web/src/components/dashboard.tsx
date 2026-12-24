"use client";

import { useDashboard, useLedger, useSales } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";

export function Dashboard({ company, branch }: { company: string; branch?: string }) {
  const dashboard = useDashboard(company, branch);
  const sales = useSales(company, branch);
  const ledger = useLedger(company);

  const cards = [
    {
      label: "Today's sales (net)",
      value: dashboard.data
        ? money((dashboard.data.today_sales_total ?? 0) - (dashboard.data.today_refund_total ?? 0))
        : undefined,
    },
    { label: "Bills today", value: dashboard.data?.today_invoices },
    { label: "Items", value: dashboard.data?.products },
    { label: "Low stock (≤5)", value: dashboard.data?.low_stock?.length ?? dashboard.data?.products },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="py-5">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">
                {dashboard.isPending ? "—" : (card.value ?? 0)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent sales</CardTitle>
          </CardHeader>
          <CardContent>
            {sales.isPending ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : sales.data?.length ? (
              <Table>
                <thead><tr><Th>Invoice</Th><Th>Date</Th><Th>Type</Th><Th>Amount</Th><Th>Paid by</Th><Th>Status</Th></tr></thead>
                <tbody>
                  {sales.data.slice(0, 8).map((row) => (
                    <tr key={row.name}>
                      <Td className="font-medium">{row.name}</Td>
                      <Td>{row.posting_date}</Td>
                      <Td>{row.order_type ?? "Counter"}</Td>
                      <Td>{money(row.grand_total)}</Td>
                      <Td>{row.payment_mode ?? "—"}</Td>
                      <Td>{row.status}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="text-sm text-slate-500">No submitted invoices yet.</p>
            )}
            {dashboard.data?.sales_by_payment_mode?.length ? (
              <p className="mt-3 text-sm text-slate-600">
                Today by payment:{" "}
                {dashboard.data.sales_by_payment_mode
                  .map((row) => `${row.payment_mode ?? "Other"} ${money(row.total)} (${row.invoices})`)
                  .join(" · ")}
              </p>
            ) : null}
            {dashboard.data?.sales_by_order_type?.length ? (
              <p className="mt-2 text-sm text-slate-600">
                Today by order type:{" "}
                {dashboard.data.sales_by_order_type
                  .map((row) => `${row.order_type ?? "Counter"} ${money(row.total)} (${row.invoices})`)
                  .join(" · ")}
              </p>
            ) : null}
            {dashboard.data?.low_stock?.length ? (
              <p className="mt-2 text-sm text-amber-700">
                Running low: {dashboard.data.low_stock.map((row) => `${row.product_name} (${row.balance})`).join(", ")}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent stock movements</CardTitle>
          </CardHeader>
          <CardContent>
            {ledger.isPending ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : ledger.data?.length ? (
              <Table>
                <thead><tr><Th>Product</Th><Th>Type</Th><Th>Qty</Th><Th>Balance</Th></tr></thead>
                <tbody>
                  {ledger.data.slice(0, 8).map((row) => (
                    <tr key={row.name}>
                      <Td className="font-medium">{row.product}</Td>
                      <Td>{row.transaction_type}</Td>
                      <Td>{row.quantity}</Td>
                      <Td>{row.balance_quantity}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="text-sm text-slate-500">No stock movements yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
