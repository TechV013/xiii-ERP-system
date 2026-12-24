"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { ApiError, method, newIdempotencyKey } from "@/lib/api";
import { useInvalidate, useProducts, useWarehouses } from "@/lib/queries";
import { money } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";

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

function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {error instanceof ApiError ? error.message : "Something went wrong"}
    </p>
  );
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
      method("xiii_retail.api.create_stock_in", {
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
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Add item</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={productForm.handleSubmit((values) => createProduct.mutate(values))}>
              <div className="space-y-1">
                <Label htmlFor="item-name">Item name</Label>
                <Input id="item-name" placeholder="e.g. Cold coffee or Amul Milk 500ml" {...productForm.register("product_name")} />
                {productForm.formState.errors.product_name && (
                  <p className="text-xs text-rose-600">{productForm.formState.errors.product_name.message}</p>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="item-sku">SKU (optional)</Label>
                  <Input id="item-sku" placeholder="Auto if blank" {...productForm.register("sku")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="item-barcode">Barcode (optional)</Label>
                  <Input id="item-barcode" placeholder="Scan or type barcode" {...productForm.register("barcode")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="item-category">Category (optional)</Label>
                  <Input id="item-category" placeholder="e.g. Beverages, Grocery" {...productForm.register("category_name")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="item-price">Selling price</Label>
                  <Input id="item-price" type="number" step="0.01" min="0" {...productForm.register("standard_rate", { valueAsNumber: true })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...productForm.register("track_inventory")} />
                Track stock for this item
              </label>
              <ErrorBox error={createProduct.error} />
              {createProduct.isSuccess && (
                <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  Item added. You can now stock it in below and sell it at the counter.
                </p>
              )}
              <Button type="submit" className="w-full" disabled={createProduct.isPending}>
                {createProduct.isPending ? "Adding…" : "Add item"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stock in (receive goods)</CardTitle>
          </CardHeader>
          <CardContent>
            {!branch ? (
              <p className="text-sm text-slate-500">Select a branch to receive stock.</p>
            ) : (
              <form className="space-y-3" onSubmit={stockForm.handleSubmit((values) => stockIn.mutate(values))}>
                <div className="space-y-1">
                  <Label htmlFor="stock-supplier">Supplier (optional)</Label>
                  <Input id="stock-supplier" placeholder="Leave blank for walk-in supplier" {...stockForm.register("supplier_name")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="stock-product">Item</Label>
                  <select
                    id="stock-product"
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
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
                    <p className="text-xs text-rose-600">{stockForm.formState.errors.product.message}</p>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="stock-qty">Quantity received</Label>
                    <Input id="stock-qty" type="number" step="0.001" min="0" {...stockForm.register("qty", { valueAsNumber: true })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="stock-rate">Purchase rate</Label>
                    <Input id="stock-rate" type="number" step="0.01" min="0" {...stockForm.register("rate", { valueAsNumber: true })} />
                  </div>
                </div>
                <ErrorBox error={stockIn.error} />
                {stockIn.isSuccess && (
                  <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    Stock received.
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={stockIn.isPending || !warehouse}>
                  {stockIn.isPending ? "Receiving…" : "Receive stock"}
                </Button>
                {!warehouse && <p className="text-xs text-slate-500">No warehouse configured for this branch yet.</p>}
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Items &amp; stock on hand</CardTitle>
        </CardHeader>
        <CardContent>
          {products.isPending ? (
            <p className="text-sm text-slate-500">Loading items…</p>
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
                {products.data.map((row) => (
                  <tr key={row.name}>
                    <Td className="font-medium">{row.product_name}</Td>
                    <Td>
                      {row.sku}
                      {row.barcode ? ` · ${row.barcode}` : ""}
                    </Td>
                    <Td>{money(row.standard_rate)}</Td>
                    <Td>{row.track_inventory ? (row.stock_balance ?? 0) : "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">No items yet. Add your first item above.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
