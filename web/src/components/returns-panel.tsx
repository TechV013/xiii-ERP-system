"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useCounterContext, useInvalidate, useInvoiceDetail, useReturns, useSales, useWarehouses } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { IconTile, PageHeader } from "@/components/ui/tile";

const returnSchema = z.object({
  invoice: z.string().min(1, "Select a bill"),
  reason: z.string().trim().min(3, "Enter a return reason"),
  refund_mode: z.enum(["Cash", "Card", "UPI", "Bank Transfer"]),
});
type ReturnValues = z.infer<typeof returnSchema>;

export function ReturnsPanel({ company, branch }: { company: string; branch: string }) {
  const client = useInvalidate();
  const sales = useSales(company, branch || undefined);
  const returns = useReturns(company, branch || undefined);
  const warehouses = useWarehouses(company, branch);
  const counter = useCounterContext(company, branch);
  const [invoice, setInvoice] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [key, setKey] = useState(() => newIdempotencyKey());
  const detail = useInvoiceDetail(company, branch, invoice);

  const form = useForm<ReturnValues>({
    resolver: zodResolver(returnSchema),
    defaultValues: { invoice: "", reason: "", refund_mode: "Cash" },
  });

  // Default to returning everything still returnable; cashier edits override per line.
  const defaults: Record<string, number> = {};
  for (const line of detail.data?.items ?? []) {
    if (line.returnable_qty > 0) defaults[line.product] = line.returnable_qty;
  }
  const effectiveQuantities: Record<string, number> = {};
  for (const line of detail.data?.items ?? []) {
    const override = quantities[line.product];
    effectiveQuantities[line.product] = Math.min(override ?? defaults[line.product] ?? 0, line.returnable_qty);
  }

  const warehouse =
    counter.data?.default_warehouse &&
    warehouses.data?.some((row) => row.name === counter.data?.default_warehouse)
      ? counter.data.default_warehouse
      : detail.data?.invoice.warehouse ?? warehouses.data?.[0]?.name ?? "";

  const selectedItems = (detail.data?.items ?? [])
    .map((line) => ({ product: line.product, qty: Number(effectiveQuantities[line.product] ?? 0), rate: line.rate }))
    .filter((line) => line.qty > 0);
  const refundTotal = selectedItems.reduce((sum, line) => sum + line.qty * line.rate, 0);

  const mutation = useMutation({
    mutationFn: (values: ReturnValues) =>
      method<{ name: string }>("xiii_retail.api.create_pos_return", {
        company,
        branch,
        invoice: values.invoice,
        warehouse,
        reason: values.reason,
        refund_mode: values.refund_mode,
        idempotency_key: key,
        items: selectedItems,
      }),
    onSuccess: async () => {
      setQuantities({});
      setKey(newIdempotencyKey());
      await Promise.all([
        client.invalidateQueries({ queryKey: ["invoice-detail"] }),
        client.invalidateQueries({ queryKey: ["returns"] }),
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["ledger"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["sales"] }),
      ]);
    },
  });

  if (!branch) {
    return (
      <div className="space-y-5">
        <PageHeader
          icon={<RotateCcw strokeWidth={1.7} />}
          title="Returns"
          description={company}
        />
        <Card className="animate-rise">
          <CardContent>
            <EmptyState
              icon={<RotateCcw strokeWidth={1.6} />}
              title="Select a branch"
              description="Returns need a branch because stock goes back to that location."
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<RotateCcw strokeWidth={1.7} />}
        title="Returns"
        description={`${company} · ${branch} · Refund against an existing bill`}
        actions={<Badge tone="neutral">{returns.data?.length ?? 0} returns</Badge>}
      />

      <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Card className="animate-rise">
          <CardHeader>
            <div className="flex items-center gap-3">
              <IconTile tone="gold" size="sm" aria-hidden="true">
                <RotateCcw strokeWidth={1.75} />
              </IconTile>
              <CardTitle>Return items from a bill</CardTitle>
            </div>
            <Badge tone={selectedItems.length ? "gold" : "neutral"}>{selectedItems.length} lines</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="return-invoice">Bill</Label>
                <Select
                  id="return-invoice"
                  {...form.register("invoice", {
                    onChange: (event) => {
                      setInvoice(event.target.value);
                      setQuantities({});
                    },
                  })}
                >
                  <option value="">Select a bill</option>
                  {sales.data?.map((row) => (
                    <option key={row.name} value={row.name}>
                      {row.name} · {row.posting_date} · {money(row.grand_total)}
                    </option>
                  ))}
                </Select>
                {form.formState.errors.invoice && (
                  <p className="text-xs text-rust">{form.formState.errors.invoice.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="return-reason">Reason</Label>
                <Input id="return-reason" placeholder="e.g. Customer return" {...form.register("reason")} />
                {form.formState.errors.reason && (
                  <p className="text-xs text-rust">{form.formState.errors.reason.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="refund-mode">Refund to</Label>
                <Select id="refund-mode" {...form.register("refund_mode")}>
                  <option>Cash</option>
                  <option>Card</option>
                  <option>UPI</option>
                  <option>Bank Transfer</option>
                </Select>
              </div>
            </div>

            {detail.isPending && invoice ? (
              <TableSkeleton rows={3} cols={5} />
            ) : null}
            {detail.isError ? (
              <Notice tone="error">Could not load this bill.</Notice>
            ) : null}
            {detail.data ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>Sold</Th>
                    <Th>Already returned</Th>
                    <Th>Return qty</Th>
                    <Th>Rate</Th>
                  </tr>
                </thead>
                <tbody>
                  {detail.data.items.map((line) => (
                    <tr key={line.product} className="hover:bg-paper-2/60">
                      <Td className="font-medium text-ink">
                        {line.product_name ?? line.product}
                      </Td>
                      <Td className="num">{line.qty}</Td>
                      <Td className="num">{line.already_returned}</Td>
                      <Td>
                        <Input
                          type="number"
                          min="0"
                          step="0.001"
                          className="num h-8 w-24 text-xs"
                          aria-label={`Return quantity for ${line.product_name ?? line.product}`}
                          value={effectiveQuantities[line.product] ?? 0}
                          disabled={line.returnable_qty <= 0}
                          onChange={(event) => {
                            const qty = Math.min(
                              Math.max(0, Number(event.target.value) || 0),
                              line.returnable_qty,
                            );
                            setQuantities((prev) => ({ ...prev, [line.product]: qty }));
                          }}
                        />
                      </Td>
                      <Td className="num">{money(line.rate)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}

            <div className="flex items-center justify-between rounded-md border border-gold/30 bg-gold/[0.08] px-3 py-2">
              <span className="text-xs font-medium uppercase tracking-wide text-ink-3">Refund total</span>
              <span className="num text-sm font-semibold text-ink">{money(refundTotal)}</span>
            </div>

            {mutation.isError ? (
              <Notice tone="error">
                {mutation.error instanceof ApiError ? mutation.error.message : "Return failed"}
              </Notice>
            ) : null}
            {mutation.isSuccess ? (
              <Notice tone="success">
                Return {mutation.data?.name} recorded. Stock is back on hand and the refund is logged.
              </Notice>
            ) : null}
            {!warehouse && invoice ? (
              <Notice tone="warning">No warehouse configured for this branch yet.</Notice>
            ) : null}

            <Button
              type="submit"
              variant="dark"
              className="w-full"
              disabled={mutation.isPending || !selectedItems.length || !warehouse}
            >
              {mutation.isPending
                ? "Recording return…"
                : `Record return · ${money(refundTotal)}`}
            </Button>
          </CardContent>
        </Card>
      </form>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>Recent returns</CardTitle>
          <Badge>{returns.data?.length ?? 0} total</Badge>
        </CardHeader>
        <CardContent>
          {returns.isPending ? (
            <TableSkeleton rows={4} cols={6} />
          ) : returns.data?.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>Return</Th>
                  <Th>Bill</Th>
                  <Th>Date</Th>
                  <Th>Refund</Th>
                  <Th>Mode</Th>
                  <Th>Reason</Th>
                </tr>
              </thead>
              <tbody>
                {returns.data.slice(0, 10).map((row) => (
                  <tr key={row.name} className="hover:bg-paper-2/60">
                    <Td className="font-medium text-ink">{row.name}</Td>
                    <Td>{row.invoice}</Td>
                    <Td>{row.return_date}</Td>
                    <Td className="num font-medium text-ink">{money(row.refund_amount)}</Td>
                    <Td>
                      <Badge>{row.refund_mode ?? "—"}</Badge>
                    </Td>
                    <Td className="text-ink-3">{row.reason ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={<RotateCcw strokeWidth={1.6} />}
              title="No returns recorded yet"
              description="Pick a bill above to record a refund and return items to stock."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}