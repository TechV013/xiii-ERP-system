"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useCounterContext, useInvalidate, useOpenShift, useProducts, useWarehouses } from "@/lib/queries";
import { ShiftBar } from "@/components/shift-bar";
import { posInvoiceSchema, type PosInvoiceValues } from "@/lib/schemas";
import type { BarcodeLookup, CartLine, Product } from "@/lib/types";
import { money } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";

type Receipt = {
  name: string;
  lines: CartLine[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid: number;
  change: number;
  paymentMode: string;
  orderType: string;
};

const round2 = (value: number) => Number(value.toFixed(2));

export function PosTerminal({ company, branch }: { company: string; branch: string }) {
  const [search, setSearch] = useState("");
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [key, setKey] = useState(() => newIdempotencyKey());
  const scanRef = useRef<HTMLInputElement>(null);
  const client = useInvalidate();
  const warehouses = useWarehouses(company, branch);
  const counter = useCounterContext(company, branch);
  const shiftQuery = useOpenShift(company, branch);
  const openShift = shiftQuery.data?.shift ?? null;
  const products = useProducts(company, search, Boolean(company));

  const warehouse =
    counter.data?.default_warehouse && warehouses.data?.some((row) => row.name === counter.data?.default_warehouse)
      ? counter.data.default_warehouse
      : (warehouses.data?.[0]?.name ?? "");
  const taxRate = counter.data?.tax_rate ?? 0;

  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.qty * line.rate, 0), [cart]);
  // Backend taxes the pre-discount subtotal (XIII POS Invoice.validate) — mirror it here.
  const tax = useMemo(() => round2((subtotal * taxRate) / 100), [subtotal, taxRate]);
  const total = useMemo(() => round2(Math.max(0, subtotal - discount + tax)), [subtotal, discount, tax]);

  const form = useForm<PosInvoiceValues>({
    resolver: zodResolver(posInvoiceSchema),
    defaultValues: {
      company,
      branch,
      warehouse: "",
      shift: "",
      order_type: "Counter",
      order_note: "",
      items: [],
      discount_amount: 0,
      paid_amount: 0,
      payment_mode: "Cash",
      idempotency_key: key,
    },
  });

  const focusScan = () => scanRef.current?.focus();

  useEffect(() => {
    form.setValue("company", company);
    form.setValue("branch", branch);
  }, [company, branch, form]);

  useEffect(() => {
    if (warehouse) form.setValue("warehouse", warehouse);
  }, [warehouse, form]);

  useEffect(() => {
    form.setValue("shift", openShift?.name ?? "");
  }, [openShift?.name, form]);

  useEffect(() => {
    form.setValue("items", cart.map(({ product, qty, rate }) => ({ product, qty, rate })));
    form.setValue("discount_amount", discount);
    form.setValue("paid_amount", total);
    form.setValue("idempotency_key", key);
    // paid_amount mirrors the live total; cashier can still overwrite it before checkout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, discount, total, key]);

  useEffect(() => {
    focusScan();
  }, []);

  const mutation = useMutation({
    mutationFn: (values: PosInvoiceValues) => method<{ name: string }>("xiii_retail.api.create_pos_invoice", values),
    onSuccess: async (data, values) => {
      setReceipt({
        name: data?.name ?? "Sale",
        lines: cart,
        subtotal: round2(subtotal),
        discount: round2(discount),
        tax,
        total,
        paid: round2(values.paid_amount || total),
        change: round2((values.paid_amount || total) - total),
        paymentMode: values.payment_mode,
        orderType: values.order_type ?? "Counter",
      });
      setCart([]);
      setDiscount(0);
      setSearch("");
      setScanMessage(null);
      const nextKey = newIdempotencyKey();
      setKey(nextKey);
      form.reset({ ...values, items: [], order_note: "", discount_amount: 0, paid_amount: 0, idempotency_key: nextKey });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["ledger"] }),
        client.invalidateQueries({ queryKey: ["sales"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["shift"] }),
        client.invalidateQueries({ queryKey: ["stock"] }),
      ]);
      focusScan();
    },
  });

  const add = (product: Product) => {
    setCart((lines) => {
      const existing = lines.find((line) => line.product === product.name);
      if (existing) {
        return lines.map((line) =>
          line.product === product.name ? { ...line, qty: Number((line.qty + 1).toFixed(3)) } : line,
        );
      }
      return [
        ...lines,
        {
          product: product.name,
          product_name: product.product_name,
          qty: 1,
          rate: Number(product.standard_rate ?? 0),
        },
      ];
    });
    setScanMessage(null);
    focusScan();
  };

  const handleScanOrSearch = async () => {
    const code = search.trim();
    if (!code) return;
    setScanMessage(null);
    try {
      const result = await method<BarcodeLookup>("xiii_retail.api.lookup_barcode", { company, barcode: code });
      if (result.found && result.product && typeof result.product === "object") {
        add({ ...result.product, standard_rate: result.price ?? result.product.standard_rate });
        setSearch("");
        return;
      }
    } catch {
      // Fall through to the quick-search result below.
    }
    const rows = products.data ?? [];
    const exact = rows.find(
      (row) =>
        row.sku?.toLowerCase() === code.toLowerCase() || row.barcode?.toLowerCase() === code.toLowerCase(),
    );
    const pick = exact ?? (rows.length === 1 ? rows[0] : undefined);
    if (pick) {
      add(pick);
      setSearch("");
    } else {
      setScanMessage(`No item found for “${code}”. Scan again or pick from the list.`);
    }
  };

  const paidAmount = Number(useWatch({ control: form.control, name: "paid_amount" }) || 0);
  const change = round2(paidAmount - total);

  return (
    <div className="space-y-5">
      <ShiftBar company={company} branch={branch} shift={openShift} />
      <form
        className="grid gap-5 lg:grid-cols-2"
        onSubmit={form.handleSubmit(
          (values) => mutation.mutate({ ...values, paid_amount: Math.max(values.paid_amount || 0, total) }),
          () => document.getElementById("scan")?.focus(),
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle>Scan or search items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="scan">Barcode / search</Label>
              <Input
                id="scan"
                ref={scanRef}
                autoFocus
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setScanMessage(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleScanOrSearch();
                  }
                }}
                placeholder="Scan barcode or type name / SKU, then Enter"
                aria-label="Scan barcode or search products"
                onBlur={() => {
                  // Keep the counter ready for the next scan.
                  window.setTimeout(focusScan, 0);
                }}
              />
              <p className="text-xs text-slate-500">
                A barcode scanner types here and presses Enter — the item is added automatically.
              </p>
            </div>
            {products.isError && <p className="text-sm text-rose-600">Could not load products.</p>}
            {products.isPending && <p className="text-sm text-slate-500">Loading items…</p>}
            {scanMessage && (
              <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {scanMessage}
              </p>
            )}
            {products.data?.length === 0 && !products.isPending && (
              <p className="text-sm text-slate-500">No items yet. Add items from the Items &amp; stock tab.</p>
            )}
            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {products.data?.map((product) => (
                <button
                  key={product.name}
                  type="button"
                  onClick={() => add(product)}
                  className="flex min-h-14 w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-brand-500 hover:bg-brand-50"
                >
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{product.product_name}</span>
                    <span className="text-xs text-slate-500">
                      {product.sku}
                      {product.barcode ? ` · ${product.barcode}` : ""}
                      {product.track_inventory ? ` · Stock: ${product.stock_balance ?? 0}` : " · No stock tracking"}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-slate-700">{money(product.standard_rate)}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Current sale</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {cart.length === 0 ? (
              <p className="text-sm text-slate-500">Scan an item or tap a product to start a sale.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>Qty</Th>
                    <Th>Rate</Th>
                    <Th>Amount</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((line) => (
                    <tr key={line.product}>
                      <Td>
                        <span className="block font-medium">{line.product_name}</span>
                        <span className="text-xs text-slate-400">{line.product}</span>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Decrease quantity of ${line.product_name}`}
                            onClick={() =>
                              setCart((lines) =>
                                lines
                                  .map((item) =>
                                    item.product === line.product
                                      ? { ...item, qty: Number((item.qty - 1).toFixed(3)) }
                                      : item,
                                  )
                                  .filter((item) => item.qty > 0),
                              )
                            }
                          >
                            −
                          </Button>
                          <Input
                            type="number"
                            min="0.001"
                            step="0.001"
                            className="w-20"
                            aria-label={`Quantity for ${line.product_name}`}
                            value={line.qty}
                            onChange={(event) => {
                              const qty = Number(event.target.value);
                              setCart((lines) =>
                                lines.map((item) => (item.product === line.product ? { ...item, qty } : item)),
                              );
                            }}
                            onBlur={focusScan}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Increase quantity of ${line.product_name}`}
                            onClick={() =>
                              setCart((lines) =>
                                lines.map((item) =>
                                  item.product === line.product
                                    ? { ...item, qty: Number((item.qty + 1).toFixed(3)) }
                                    : item,
                                ),
                              )
                            }
                          >
                            +
                          </Button>
                        </div>
                      </Td>
                      <Td>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          className="w-24"
                          aria-label={`Rate for ${line.product_name}`}
                          value={line.rate}
                          onChange={(event) => {
                            const rate = Number(event.target.value);
                            setCart((lines) =>
                              lines.map((item) => (item.product === line.product ? { ...item, rate } : item)),
                            );
                          }}
                          onBlur={focusScan}
                        />
                      </Td>
                      <Td className="font-medium">{money(line.qty * line.rate)}</Td>
                      <Td>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setCart((lines) => lines.filter((item) => item.product !== line.product));
                            focusScan();
                          }}
                        >
                          Remove
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="order_type">Order type</Label>
                <select
                  id="order_type"
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  {...form.register("order_type")}
                >
                  <option>Counter</option>
                  <option>Dine-in</option>
                  <option>Takeaway</option>
                  <option>Delivery</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="order_note">Order note (optional)</Label>
                <Input
                  id="order_note"
                  placeholder="e.g. less spicy, no onion"
                  maxLength={120}
                  {...form.register("order_note")}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="discount_amount">Discount</Label>
                <Input
                  id="discount_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={discount || ""}
                  placeholder="0"
                  onChange={(event) => setDiscount(Number(event.target.value) || 0)}
                  onBlur={focusScan}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="payment_mode">Payment mode</Label>
                <select
                  id="payment_mode"
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  {...form.register("payment_mode")}
                >
                  <option>Cash</option>
                  <option>Card</option>
                  <option>UPI</option>
                  <option>Bank Transfer</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="paid_amount">Amount tendered</Label>
                <Input id="paid_amount" type="number" step="0.01" min="0" {...form.register("paid_amount", { valueAsNumber: true })} />
                {form.formState.errors.paid_amount && (
                  <p className="text-xs text-rose-600">{form.formState.errors.paid_amount.message}</p>
                )}
              </div>
            </div>

            <dl className="space-y-1 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Subtotal</dt>
                <dd>{money(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Discount</dt>
                  <dd>−{money(discount)}</dd>
                </div>
              )}
              {tax > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tax ({taxRate}%)</dt>
                  <dd>{money(tax)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <dt className="text-slate-500">Total</dt>
                <dd className="text-xl font-semibold">{money(total)}</dd>
              </div>
              {change > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <dt>Change due</dt>
                  <dd>{money(change)}</dd>
                </div>
              )}
            </dl>

            {form.formState.errors.items && (
              <p className="text-xs text-rose-600">{form.formState.errors.items.message ?? "Invalid cart"}</p>
            )}
            <input type="hidden" {...form.register("warehouse")} />
            <input type="hidden" {...form.register("shift")} />
            <input type="hidden" {...form.register("idempotency_key")} />
            <input type="hidden" {...form.register("discount_amount")} />

            {mutation.isError && (
              <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {mutation.error instanceof ApiError ? mutation.error.message : "Checkout failed"}
              </p>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={mutation.isPending || !cart.length || !warehouse || shiftQuery.isPending || !openShift}
            >
              {mutation.isPending
                ? "Recording…"
                : !openShift
                  ? "Open a shift to start selling"
                  : `Complete sale · ${money(total)}`}
            </Button>
            {!openShift && !shiftQuery.isPending && (
              <p className="text-xs text-slate-500">Sales are recorded on your open shift for day-end cash reconciliation.</p>
            )}
            {!warehouse && cart.length > 0 && (
              <p className="text-xs text-slate-500">No warehouse configured for this branch yet.</p>
            )}
          </CardContent>
        </Card>
      </form>

      {receipt && (
        <Card className="print:shadow-none">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Receipt · {receipt.name} · {receipt.orderType}</CardTitle>
            <div className="flex gap-2 print:hidden">
              <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                Print receipt
              </Button>
              <Button type="button" size="sm" onClick={() => setReceipt(null)}>
                New sale
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Qty</Th>
                  <Th>Rate</Th>
                  <Th>Amount</Th>
                </tr>
              </thead>
              <tbody>
                {receipt.lines.map((line) => (
                  <tr key={line.product}>
                    <Td className="font-medium">{line.product_name}</Td>
                    <Td>{line.qty}</Td>
                    <Td>{money(line.rate)}</Td>
                    <Td>{money(line.qty * line.rate)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Subtotal</dt>
                <dd>{money(receipt.subtotal)}</dd>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Discount</dt>
                  <dd>−{money(receipt.discount)}</dd>
                </div>
              )}
              {receipt.tax > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tax</dt>
                  <dd>{money(receipt.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold">
                <dt>Total ({receipt.paymentMode})</dt>
                <dd>{money(receipt.total)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Paid · Change</dt>
                <dd>
                  {money(receipt.paid)} · {money(receipt.change)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
