"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Coffee,
  CreditCard,
  Minus,
  Package,
  Plus,
  Printer,
  ScanBarcode,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  Truck,
  UtensilsCrossed,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useCounterContext, useInvalidate, useOpenShift, useProducts, useWarehouses } from "@/lib/queries";
import { ShiftBar } from "@/components/shift-bar";
import { posInvoiceSchema, type PosInvoiceValues } from "@/lib/schemas";
import type { z } from "zod";
import type { BarcodeLookup, CartLine, Product } from "@/lib/types";
import { money } from "@/lib/utils";
import { parseScannedCode } from "@/lib/qr";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented";
import { PanelSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { IconTile, PageHeader, Pill } from "@/components/ui/tile";
import { QrScannerModal } from "@/components/ui/qr-scanner-modal";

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

type OrderType = NonNullable<z.infer<typeof posInvoiceSchema>["order_type"]>;
type PaymentMode = z.infer<typeof posInvoiceSchema>["payment_mode"];

const ORDER_TYPES: ReadonlyArray<SegmentedOption<OrderType>> = [
  { value: "Counter", label: "Counter", icon: <Store strokeWidth={1.7} /> },
  { value: "Dine-in", label: "Dine-in", icon: <UtensilsCrossed strokeWidth={1.7} /> },
  { value: "Takeaway", label: "Takeaway", icon: <ShoppingBag strokeWidth={1.7} /> },
  { value: "Delivery", label: "Delivery", icon: <Truck strokeWidth={1.7} /> },
];

const PAYMENT_MODES: ReadonlyArray<SegmentedOption<PaymentMode>> = [
  { value: "Cash", label: "Cash", icon: <Banknote strokeWidth={1.7} /> },
  { value: "Card", label: "Card", icon: <CreditCard strokeWidth={1.7} /> },
  { value: "UPI", label: "UPI", icon: <Smartphone strokeWidth={1.7} /> },
  { value: "Bank Transfer", label: "Bank", icon: <Building2 strokeWidth={1.7} /> },
];

const round2 = (value: number) => Number(value.toFixed(2));

function productTone(product: Product): "gold" | "sage" | "cream" | "parchment" {
  const text = `${product.category ?? ""} ${product.product_name}`.toLowerCase();
  if (/bev|coffee|tea|drink|juice/.test(text)) return "gold";
  if (/food|snack|bake|cake|pastry/.test(text)) return "cream";
  if (/groc|milk|dairy|grocery/.test(text)) return "sage";
  return "parchment";
}

export function PosTerminal({ company, branch }: { company: string; branch: string }) {
  const [search, setSearch] = useState("");
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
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

  const handleLookupCode = async (rawCode: string) => {
    const code = parseScannedCode(rawCode);
    if (!code) return;
    setScanMessage(null);
    try {
      const result = await method<BarcodeLookup>("xiii_retail.api.lookup_barcode", { company, barcode: code });
      if (result.found && result.product && typeof result.product === "object") {
        add({ ...result.product, standard_rate: result.price ?? result.product.standard_rate });
        setSearch("");
        focusScan();
        return;
      }
    } catch {
      // Fall through to the quick-search result below.
    }
    const rows = products.data ?? [];
    const exact = rows.find(
      (row) =>
        row.name === code ||
        row.sku?.toLowerCase() === code.toLowerCase() ||
        row.barcode?.toLowerCase() === code.toLowerCase(),
    );
    let pick = exact;
    if (!pick) {
      // QR product IDs may not be in the first page of products; query the backend directly.
      const found = await method<Product[]>("xiii_retail.api.get_products", { company, search: code, limit: 50 }).catch(
        () => [],
      );
      pick = found.find(
        (row) =>
          row.name === code ||
          row.sku?.toLowerCase() === code.toLowerCase() ||
          row.barcode?.toLowerCase() === code.toLowerCase(),
      );
    }
    if (pick) {
      add(pick);
      setSearch("");
      focusScan();
    } else {
      setScanMessage(`No item found for "${code}". Scan again or pick from the list.`);
      focusScan();
    }
  };

  const handleScanOrSearch = async () => {
    await handleLookupCode(search);
  };
  const paidAmount = Number(useWatch({ control: form.control, name: "paid_amount" }) || 0);
  const change = round2(paidAmount - total);
  const orderType: OrderType = useWatch({ control: form.control, name: "order_type" }) || "Counter";
  const paymentMode: PaymentMode = useWatch({ control: form.control, name: "payment_mode" }) || "Cash";

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ShoppingBag strokeWidth={1.7} />}
        title="Counter / POS"
        description={`${branch} · Scan or tap items to build a bill`}
        actions={<Pill>Tax {taxRate}%</Pill>}
      />

      <ShiftBar company={company} branch={branch} shift={openShift} />

      <form
        className="grid items-start gap-5 lg:grid-cols-[1.06fr_0.94fr]"
        onSubmit={form.handleSubmit(
          (values) => mutation.mutate({ ...values, paid_amount: Math.max(values.paid_amount || 0, total) }),
          () => document.getElementById("scan")?.focus(),
        )}
      >
        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>Items</CardTitle>
            <Badge tone="gold">{products.data?.length ?? 0} available</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="scan">Barcode / search</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanBarcode
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-deep"
                    strokeWidth={1.7}
                  />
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
                    className="pl-10"
                    onBlur={() => {
                      // Keep the counter ready for the next scan.
                      window.setTimeout(focusScan, 0);
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Open camera scanner"
                >
                  <ScanBarcode className="h-4 w-4" strokeWidth={1.7} />
                  Scan
                </Button>
              </div>
              <p className="text-[11px] text-muted">
                A barcode scanner types here and presses Enter. On mobile, use the camera scan button.
              </p>
            </div>

            {products.isError ? <Notice tone="error">Could not load products.</Notice> : null}
            {scanMessage ? <Notice tone="warning">{scanMessage}</Notice> : null}
            {products.isPending ? <PanelSkeleton /> : null}

            {!products.isPending && products.data?.length === 0 ? (
              <EmptyState
                icon={<Package strokeWidth={1.6} />}
                title="No items yet"
                description="Add your first item in Items & stock in, then stock it to start selling."
              />
            ) : null}

            <div className="grid max-h-[540px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {products.data?.map((product) => {
                const low = Boolean(product.track_inventory) && Number(product.stock_balance ?? 0) <= 5;
                const tone = productTone(product);
                const Beverage = /bev|coffee|tea|drink|juice/i.test(`${product.category ?? ""} ${product.product_name}`);
                return (
                  <button
                    key={product.name}
                    type="button"
                    onClick={() => add(product)}
                    className="group flex min-h-[76px] items-center gap-3 rounded-[13px] border border-line/80 bg-paper/60 p-3 text-left transition-all duration-200 ease-[var(--ease-spring)] hover:-translate-y-0.5 hover:border-gold/60 hover:bg-white hover:shadow-raised active:translate-y-0 active:scale-[0.98]"
                  >
                    <IconTile tone={tone} size="md" aria-hidden="true">
                      {Beverage ? <Coffee strokeWidth={1.65} /> : <Package strokeWidth={1.65} />}
                    </IconTile>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{product.product_name}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        <span className="truncate">{product.sku}</span>
                        {product.track_inventory ? (
                          <Badge tone={low ? "rust" : "neutral"}>
                            Stock {product.stock_balance ?? 0}
                          </Badge>
                        ) : null}
                      </span>
                    </span>
                    <span className="num shrink-0 text-sm font-semibold text-ink">{money(product.standard_rate)}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="animate-rise lg:sticky lg:top-[76px]">
          <CardHeader>
            <CardTitle>Current sale</CardTitle>
            <Badge tone={cart.length ? "gold" : "neutral"}>{cart.length} items</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {cart.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag strokeWidth={1.6} />}
                title="Your cart is empty"
                description="Scan an item or tap a product tile to start a sale."
              />
            ) : (
              <div className="space-y-1.5">
                {cart.map((line) => (
                  <div
                    key={line.product}
                    className="flex flex-wrap items-center gap-2.5 rounded-[11px] border border-line/70 bg-paper/70 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{line.product_name}</p>
                      <p className="truncate text-[11px] text-muted">{line.product}</p>
                    </div>
                    <div className="flex items-center gap-1 rounded-[9px] border border-line bg-white p-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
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
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Button>
                      <Input
                        type="number"
                        min="0.001"
                        step="0.001"
                        className="num h-7 w-14 border-0 bg-transparent px-1 text-center text-xs focus-visible:ring-0"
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
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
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
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Button>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      className="num h-8 w-20 text-xs"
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
                    <span className="num w-20 text-right text-[13px] font-semibold text-ink">
                      {money(line.qty * line.rate)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted hover:text-rust"
                      aria-label={`Remove ${line.product_name}`}
                      onClick={() => {
                        setCart((lines) => lines.filter((item) => item.product !== line.product));
                        focusScan();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Order type</Label>
              <SegmentedControl
                ariaLabel="Order type"
                options={ORDER_TYPES}
                value={orderType}
                onChange={(value) => form.setValue("order_type", value, { shouldDirty: true, shouldValidate: true })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="order_note">Order note (optional)</Label>
              <Input
                id="order_note"
                placeholder="e.g. less spicy, no onion"
                maxLength={120}
                {...form.register("order_note")}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Payment mode</Label>
              <SegmentedControl
                ariaLabel="Payment mode"
                options={PAYMENT_MODES}
                value={paymentMode}
                onChange={(value) => form.setValue("payment_mode", value, { shouldDirty: true, shouldValidate: true })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="discount_amount">Discount</Label>
                <Input
                  id="discount_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  className="num"
                  value={discount || ""}
                  placeholder="0"
                  onChange={(event) => setDiscount(Number(event.target.value) || 0)}
                  onBlur={focusScan}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="paid_amount">Amount tendered</Label>
                <Input
                  id="paid_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  className="num"
                  {...form.register("paid_amount", { valueAsNumber: true })}
                />
                {form.formState.errors.paid_amount && (
                  <p className="text-xs text-rust">{form.formState.errors.paid_amount.message}</p>
                )}
              </div>
            </div>

            <dl className="space-y-1.5 rounded-[12px] border border-gold/30 bg-gold/[0.08] p-4 text-sm">
              <div className="flex justify-between text-ink-3">
                <dt>Subtotal</dt>
                <dd className="num">{money(subtotal)}</dd>
              </div>
              {discount > 0 ? (
                <div className="flex justify-between text-ink-3">
                  <dt>Discount</dt>
                  <dd className="num">−{money(discount)}</dd>
                </div>
              ) : null}
              {tax > 0 ? (
                <div className="flex justify-between text-ink-3">
                  <dt>Tax ({taxRate}%)</dt>
                  <dd className="num">{money(tax)}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-gold/30 pt-2">
                <dt className="font-medium text-ink">Total</dt>
                <dd className="num text-3xl font-semibold tracking-tight text-ink">{money(total)}</dd>
              </div>
              {change > 0 ? (
                <div className="flex justify-between font-medium text-sage">
                  <dt>Change due</dt>
                  <dd className="num">{money(change)}</dd>
                </div>
              ) : null}
            </dl>

            {form.formState.errors.items ? (
              <Notice tone="error">{form.formState.errors.items.message ?? "Invalid cart"}</Notice>
            ) : null}
            <input type="hidden" {...form.register("warehouse")} />
            <input type="hidden" {...form.register("shift")} />
            <input type="hidden" {...form.register("idempotency_key")} />
            <input type="hidden" {...form.register("discount_amount")} />

            {mutation.isError ? (
              <Notice tone="error">
                {mutation.error instanceof ApiError ? mutation.error.message : "Checkout failed"}
              </Notice>
            ) : null}
            <Button
              type="submit"
              size="lg"
              variant="dark"
              className="w-full"
              disabled={mutation.isPending || !cart.length || !warehouse || shiftQuery.isPending || !openShift}
            >
              <Check className="h-4 w-4" strokeWidth={1.9} />
              {mutation.isPending
                ? "Recording…"
                : !openShift
                  ? "Open a shift to start selling"
                  : `Complete sale · ${money(total)}`}
            </Button>
            {!openShift && !shiftQuery.isPending ? (
              <p className="text-center text-[11px] text-muted">
                Sales are recorded on your open shift for day-end cash reconciliation.
              </p>
            ) : null}
            {!warehouse && cart.length > 0 ? (
              <Notice tone="warning">No warehouse configured for this branch yet.</Notice>
            ) : null}
          </CardContent>
        </Card>
      </form>

      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          focusScan();
        }}
        onScanSuccess={(barcode) => {
          setScannerOpen(false);
          void handleLookupCode(barcode);
        }}
      />

      {receipt ? (
        <Card className="animate-rise print:shadow-none">
          <CardContent className="space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
              <IconTile tone="sage" size="lg" className="animate-pop" aria-hidden="true">
                <CheckCircle2 strokeWidth={1.75} />
              </IconTile>
              <div className="flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-deep">Sale recorded</p>
                <h3 className="font-serif text-[28px] leading-tight text-ink">{money(receipt.total)}</h3>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <Badge tone="gold">{receipt.orderType}</Badge>
                <Badge>{receipt.name}</Badge>
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Print receipt
                </Button>
                <Button type="button" size="sm" onClick={() => setReceipt(null)}>
                  New sale
                </Button>
              </div>
            </div>

            <div className="max-w-xl">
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
                      <Td className="font-medium text-ink">{line.product_name}</Td>
                      <Td className="num">{line.qty}</Td>
                      <Td className="num">{money(line.rate)}</Td>
                      <Td className="num font-medium text-ink">{money(line.qty * line.rate)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between text-ink-3">
                  <dt>Subtotal</dt>
                  <dd className="num">{money(receipt.subtotal)}</dd>
                </div>
                {receipt.discount > 0 ? (
                  <div className="flex justify-between text-ink-3">
                    <dt>Discount</dt>
                    <dd className="num">−{money(receipt.discount)}</dd>
                  </div>
                ) : null}
                {receipt.tax > 0 ? (
                  <div className="flex justify-between text-ink-3">
                    <dt>Tax</dt>
                    <dd className="num">{money(receipt.tax)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-line pt-2 text-base font-semibold text-ink">
                  <dt>Total ({receipt.paymentMode})</dt>
                  <dd className="num">{money(receipt.total)}</dd>
                </div>
                <div className="flex justify-between text-xs text-muted">
                  <dt>Paid · Change</dt>
                  <dd className="num">
                    {money(receipt.paid)} · {money(receipt.change)}
                  </dd>
                </div>
              </dl>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
