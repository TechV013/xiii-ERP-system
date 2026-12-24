"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useCounterContext, useInvalidate, useInvoiceDetail, useReturns, useSales, useWarehouses } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";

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
      <Card>
        <CardHeader>
          <CardTitle>Select a branch</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600">Returns need a branch because stock goes back to that location.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Card>
          <CardHeader>
            <CardTitle>Return items from a bill</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="return-invoice">Bill</Label>
                <select
                  id="return-invoice"
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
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
                </select>
                {form.formState.errors.invoice && (
                  <p className="text-xs text-rose-600">{form.formState.errors.invoice.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="return-reason">Reason</Label>
                <Input id="return-reason" placeholder="e.g. Customer return" {...form.register("reason")} />
                {form.formState.errors.reason && (
                  <p className="text-xs text-rose-600">{form.formState.errors.reason.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="refund-mode">Refund to</Label>
                <select
                  id="refund-mode"
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  {...form.register("refund_mode")}
                >
                  <option>Cash</option>
                  <option>Card</option>
                  <option>UPI</option>
                  <option>Bank Transfer</option>
                </select>
              </div>
            </div>

            {detail.isPending && invoice && <p className="text-sm text-slate-500">Loading bill…</p>}
            {detail.isError && <p className="text-sm text-rose-600">Could not load this bill.</p>}
            {detail.data && (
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
                    <tr key={line.name}>
                      <Td className="font-medium">{line.product_name ?? line.product}</Td>
                      <Td>{line.qty}</Td>
                      <Td>{line.already_returned}</Td>
                      <Td>
                        <Input
                          type="number"
                          min="0"
                          step="0.001"
                          className="w-24"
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
                      <Td>{money(line.rate)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <span className="text-sm text-slate-600">
                Refund total: <span className="text-base font-semibold text-slate-900">{money(refundTotal)}</span>
              </span>
              <Button type="submit" disabled={mutation.isPending || !selectedItems.length || !warehouse}>
                {mutation.isPending ? "Recording return…" : "Record return"}
              </Button>
            </div>
            {mutation.isError && (
              <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {mutation.error instanceof ApiError ? mutation.error.message : "Return failed"}
              </p>
            )}
            {mutation.isSuccess && (
              <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                Return {mutation.data?.name} recorded. Stock is back on hand and the refund is logged.
              </p>
            )}
            {!warehouse && invoice && (
              <p className="text-xs text-slate-500">No warehouse configured for this branch yet.</p>
            )}
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Recent returns</CardTitle>
        </CardHeader>
        <CardContent>
          {returns.isPending ? (
            <p className="text-sm text-slate-500">Loading…</p>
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
                  <tr key={row.name}>
                    <Td className="font-medium">{row.name}</Td>
                    <Td>{row.invoice}</Td>
                    <Td>{row.return_date}</Td>
                    <Td>{money(row.refund_amount)}</Td>
                    <Td>{row.refund_mode ?? "—"}</Td>
                    <Td>{row.reason ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">No returns recorded yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
