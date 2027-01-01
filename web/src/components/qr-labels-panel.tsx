"use client";

import { Check, Package, Printer, QrCode } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useProducts } from "@/lib/queries";
import { qrDataUrl, qrPayloadForProduct } from "@/lib/qr";
import { money } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PanelSkeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/tile";

export function QrLabelsPanel({ company }: { company: string }) {
  const products = useProducts(company, "", Boolean(company));
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState<{ mode: "all" | "custom"; names: Set<string> }>({
    mode: "all",
    names: new Set(),
  });
  const [copies, setCopies] = useState(1);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const rows = useMemo(() => products.data ?? [], [products.data]);
  const selected = useMemo(
    () => (selection.mode === "all" ? new Set(rows.map((row) => row.name)) : selection.names),
    [rows, selection],
  );

  useEffect(() => {
    if (!rows.length) return;
    let cancelled = false;
    void Promise.all(
      rows.map(async (row) => [row.name, await qrDataUrl(qrPayloadForProduct(row), 200)] as const),
    ).then((entries) => {
      if (!cancelled) setQrMap(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
    // Regenerate only when the product catalog changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products.data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      `${row.product_name} ${row.sku ?? ""} ${row.barcode ?? ""}`.toLowerCase().includes(term),
    );
  }, [rows, search]);

  const selectedProducts = rows.filter((row) => selected.has(row.name));
  const labelCopies = selectedProducts.flatMap((product) =>
    Array.from({ length: copies }, (_, index) => ({ product, key: `${product.name}-${index}` })),
  );

  const setSelectionTo = (names: Set<string>) => setSelection({ mode: "custom", names });

  const toggle = (name: string) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setSelectionTo(next);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<QrCode strokeWidth={1.7} />}
        title="QR labels"
        description="Generate and print scannable QR labels for your products"
        actions={<Badge tone="gold">{selectedProducts.length} selected</Badge>}
      />

      <Card className="print:hidden">
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="label-search">Find products</Label>
              <Input
                id="label-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter by name, SKU or barcode"
              />
            </div>
            <div className="w-28 space-y-1.5">
              <Label htmlFor="label-copies">Copies / item</Label>
              <Select
                id="label-copies"
                value={copies}
                onChange={(event) => setCopies(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5, 10].map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectionTo(new Set(filtered.map((r) => r.name)))}
            >
              Select shown
            </Button>
            <Button type="button" variant="outline" onClick={() => setSelectionTo(new Set())}>
              Clear
            </Button>
            <Button type="button" disabled={!labelCopies.length} onClick={() => window.print()}>
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              Print {labelCopies.length} {labelCopies.length === 1 ? "label" : "labels"}
            </Button>
          </div>

          <p className="text-[11px] text-muted">
            Each QR label encodes the unique product ID, so it works even for items without a manufacturer barcode.
            Point the POS camera scanner at a label to add the item to the cart.
          </p>

          {products.isError ? <Notice tone="error">Could not load products.</Notice> : null}
          {products.isPending ? <PanelSkeleton /> : null}

          <div className="grid max-h-[420px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((product) => {
              const checked = selected.has(product.name);
              return (
                <button
                  key={product.name}
                  type="button"
                  onClick={() => toggle(product.name)}
                  aria-pressed={checked}
                  className={`flex items-center gap-3 rounded-[11px] border p-2.5 text-left transition-colors ${
                    checked ? "border-gold/70 bg-gold/[0.06]" : "border-line/80 bg-paper/60 hover:bg-white"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border ${
                      checked ? "border-gold-deep bg-gold-deep text-white" : "border-line bg-white"
                    }`}
                  >
                    {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.2} /> : null}
                  </span>
                  {qrMap[product.name] ? (
                    <img
                      src={qrMap[product.name]}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded border border-line bg-white p-0.5"
                    />
                  ) : (
                    <span className="h-11 w-11 shrink-0 rounded border border-line bg-white" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{product.product_name}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {product.sku} · {money(product.standard_rate)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {!products.isPending && !rows.length ? (
            <EmptyState
              icon={<Package strokeWidth={1.6} />}
              title="No items yet"
              description="Add products in Items & stock in to generate QR labels."
            />
          ) : null}
        </CardContent>
      </Card>

      {/* Printable label sheet */}
      <div className="qr-print-sheet space-y-3 print:block">
        <div className="flex items-center justify-between print:hidden">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-deep">Label preview</p>
          <span className="text-[11px] text-muted">Print on A4 or label sheets</span>
        </div>

        {labelCopies.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
            {labelCopies.map(({ product, key }) => (
              <div
                key={key}
                className="flex break-inside-avoid flex-col items-center rounded-[10px] border border-line bg-white p-3 text-center"
              >
                {qrMap[product.name] ? (
                  <img src={qrMap[product.name]} alt={`QR label for ${product.product_name}`} className="h-28 w-28" />
                ) : (
                  <div className="skeleton h-28 w-28" />
                )}
                <p className="mt-2 line-clamp-2 max-w-full text-[12px] font-semibold leading-tight text-ink">
                  {product.product_name}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-muted">
                  {product.sku} · {money(product.standard_rate)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="print:hidden text-sm text-muted">Select products above to preview and print labels.</p>
        )}
      </div>
    </div>
  );
}
