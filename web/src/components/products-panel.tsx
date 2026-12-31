"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowDownToLine, Package, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useInvalidate, useProducts, useWarehouses } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { IconTile, PageHeader } from "@/components/ui/tile";

const productSchema = z.object({
  product_name: z.string().trim().min(1, "Item name is required"),
  sku: z.string().trim().optional(),
  barcode: z.string().trim().optional(),
  category_name: z.string().trim().optional(),
  standard_rate: z.number().nonnegative("Price cannot be negative"),
  track_inventory: z.boolean(),
});
type ProductValues = z.infer<typeof productSchema>;

const stockInSchema = z.object({
  supplier_name: z.string().trim().optional(),
  product: z.string().min(1, "Select an item"),
  qty: z.number().positive("Quantity must be greater than zero"),
  rate: z.number().nonnegative("Rate cannot be negative"),
});
type StockInValues = z.infer<typeof stockInSchema>;

// Track stock mutation response type
interface StockInResponse {
  name: string;
}

export function ProductsPanel({ company, branch }: { company: string; branch: string }) {
  const client = useInvalidate();
  const products = useProducts(company, "", Boolean(company));
  const warehouses = useWarehouses(company, branch);
  const [stockKey, setStockKey] = useState(() => newIdempotencyKey());
  const warehouse = warehouses.data?.[0]?.name ?? "";

  const productForm = useForm<ProductValues>({
    resolver: zodResolver(productSchema),
    defaultValues: { product_name: "", sku: "", barcode: "", category_name: "", standard_rate: 0, track_inventory: true },
  });
  const stockForm = useForm<StockInValues>({
    resolver: zodResolver(stockInSchema),
    defaultValues: { supplier_name: "", product: "", qty: 1, rate: 0 },
  });

  const watchedProduct = useWatch({ control: stockForm.control, name: "product" });

  useEffect(() => {
    const found = products.data?.find((row) => row.name === watchedProduct);
    if (found) stockForm.setValue("rate", Number(found.standard_rate ?? 0));
  }, [products.data, stockForm, watchedProduct]);

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["products"] }),
      client.invalidateQueries({ queryKey: ["dashboard"] }),
      client.invalidateQueries({ queryKey: ["ledger"] }),
      client.invalidateQueries({ queryKey: ["stock"] }),
    ]);
  };

  const createProduct = useMutation({
    mutationFn: (values: ProductValues) =>
      method("xiii_retail.api.create_product", {
        company,
        product_name: values.product_name,
        sku: values.sku || undefined,
        barcode: values.barcode || undefined,
        category_name: values.category_name || undefined,
        standard_rate: values.standard_rate,
        track_inventory: values.track_inventory ? 1 : 0,
      }),
    onSuccess: async () => {
      productForm.reset();
      await invalidate();
    },
  });

  const stockIn = useMutation({
    mutationFn: (values: StockInValues) =>
      method<StockInResponse>("xiii_retail.api.create_stock_in", {
        company,
        branch,
        warehouse,
        supplier_name: values.supplier_name || undefined,
        idempotency_key: stockKey,
        items: [{ product: values.product, qty: values.qty, rate: values.rate }],
      }),
    onSuccess: async () => {
      stockForm.reset({ supplier_name: "", product: "", qty: 1, rate: 0 });
      setStockKey(newIdempotencyKey());
      await invalidate();
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Package strokeWidth={1.7} />}
        title="Items & stock in"
        description={`${company}${branch ? ` · ${branch}` : " · Select a branch to receive stock"}`}
        actions={<Badge tone="gold">{products.data?.length ?? 0} items</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardHeader>
            <div className="flex items-center gap-3">
              <IconTile tone="gold" size="sm" aria-hidden="true">
                <Plus strokeWidth={1.75} />
              </IconTile>
              <CardTitle>Add item</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <form className="space-y-3.5" onSubmit={productForm.handleSubmit((values) => createProduct.mutate(values))}>
              <div className="space-y-1.5">
                <Label htmlFor="item-name">Item name</Label>
                <Input id="item-name" placeholder="e.g. Cold coffee or Amul Milk 500ml" {...productForm.register("product_name")} />
                {productForm.formState.errors.product_name && (
                  <p className="text-xs text-rust">{productForm.formState.errors.product_name.message}</p>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="item-sku">SKU (optional)</Label>
                  <Input id="item-sku" placeholder="Auto if blank" {...productForm.register("sku")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-barcode">Barcode (optional)</Label>
                  <Input id="item-barcode" placeholder="Scan or type barcode" {...productForm.register("barcode")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-category">Category (optional)</Label>
                  <Input id="item-category" placeholder="e.g. Beverages, Grocery" {...productForm.register("category_name")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-price">Selling price</Label>
                  <Input
                    id="item-price"
                    type="number"
                    step="0.01"
                    min="0"
                    className="num"
                    {...productForm.register("standard_rate", { valueAsNumber: true })}
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line/60 bg-paper-2 px-3 py-2.5 text-xs font-medium text-ink-3 transition-colors hover:bg-paper-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--color-gold-deep)]"
                  {...productForm.register("track_inventory")}
                />
                Track stock for this item
              </label>
              {createProduct.error ? (
                <Notice tone="error">
                  {createProduct.error instanceof ApiError ? createProduct.error.message : "Could not add item"}
                </Notice>
              ) : null}
              {createProduct.isSuccess ? (
                <Notice tone="success">Item added. You can now stock it in below and sell it at the counter.</Notice>
              ) : null}
              <Button type="submit" className="w-full" disabled={createProduct.isPending}>
                {createProduct.isPending ? "Adding…" : "Add item"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="animate-rise">
          <CardHeader>
            <div className="flex items-center gap-3">
              <IconTile tone="parchment" size="sm" aria-hidden="true">
                <ArrowDownToLine strokeWidth={1.75} />
              </IconTile>
              <CardTitle>Stock in (receive goods)</CardTitle>
            </div>
            <Badge tone={stockIn.isSuccess ? "sage" : "neutral"}>{stockIn.data?.name ?? " Receive stock"}</Badge>
          </CardHeader>
          <CardContent>
            {!branch ? (
              <EmptyState
                icon={<ArrowDownToLine strokeWidth={1.6} />}
                title="Select a branch"
                description="Receiving stock needs a branch so the ledger knows which location to credit."
              />
            ) : (
              <form className="space-y-3.5" onSubmit={stockForm.handleSubmit((values) => stockIn.mutate(values))}>
                <div className="space-y-1.5">
                  <Label htmlFor="stock-supplier">Supplier (optional)</Label>
                  <Input id="stock-supplier" placeholder="Leave blank for walk-in supplier" {...stockForm.register("supplier_name")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="stock-product">Item</Label>
                  <select
                    id="stock-product"
                    className="h-10 w-full appearance-none rounded-md border border-line bg-white/95 px-3 pr-9 text-sm text-ink outline-none transition-all hover:border-parchment-3 focus:border-gold focus:ring-2 focus:ring-gold/20"
                    {...stockForm.register("product")}
                  >
                    <option value="">Select an item</option>
                    {products.data?.map((row) => (
                      <option key={row.name} value={row.name}>
                        {row.product_name} ({row.sku})
                      </option>
                    ))}
                  </select>
                  {stockForm.formState.errors.product && (
                    <p className="text-xs text-rust">{stockForm.formState.errors.product.message}</p>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="stock-qty">Quantity received</Label>
                    <Input id="stock-qty" type="number" step="0.001" min="0" className="num" {...stockForm.register("qty", { valueAsNumber: true })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stock-rate">Purchase rate</Label>
                    <Input id="stock-rate" type="number" step="0.01" min="0" className="num" {...stockForm.register("rate", { valueAsNumber: true })} />
                  </div>
                </div>
                {stockIn.error ? (
                  <Notice tone="error">
                    {stockIn.error instanceof ApiError ? stockIn.error.message : "Could not receive stock"}
                  </Notice>
                ) : null}
                {stockIn.isSuccess ? (
                  <Notice tone="success">Stock received and ledger updated.</Notice>
                ) : null}
                <Button type="submit" className="w-full" disabled={stockIn.isPending || !warehouse}>
                  {stockIn.isPending ? "Receiving…" : "Receive stock"}
                </Button>
                {!warehouse ? <Notice tone="warning">No warehouse configured for this branch yet.</Notice> : null}
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>Items &amp; stock on hand</CardTitle>
          <Badge tone="neutral">{products.data?.length ?? 0} total</Badge>
        </CardHeader>
        <CardContent>
          {products.isPending ? (
            <TableSkeleton rows={5} cols={4} />
          ) : products.data?.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>SKU / Barcode</Th>
                  <Th>Price</Th>
                  <Th>Stock</Th>
                </tr>
              </thead>
              <tbody>
                {products.data.map((row) => {
                  const low = Boolean(row.track_inventory) && Number(row.stock_balance ?? 0) <= 5;
                  return (
                    <tr key={row.name} className="hover:bg-paper-2/60">
                      <Td className="font-medium text-ink">{row.product_name}</Td>
                      <Td className="text-ink-3">
                        {row.sku}
                        {row.barcode ? ` · ${row.barcode}` : ""}
                      </Td>
                      <Td className="num font-medium text-ink">{money(row.standard_rate)}</Td>
                      <Td>
                        {row.track_inventory ? (
                          <Badge tone={low ? "rust" : "neutral"}>{row.stock_balance ?? 0}</Badge>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={<Package strokeWidth={1.6} />}
              title="No items yet"
              description="Add your first item above, then receive stock to start selling."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}