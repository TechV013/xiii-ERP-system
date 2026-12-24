import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});
export type LoginValues = z.infer<typeof loginSchema>;

const line = z.object({
  product: z.string().min(1),
  qty: z.number().positive("Quantity must be greater than zero"),
  rate: z.number().nonnegative("Rate cannot be negative"),
});

export const posInvoiceSchema = z.object({
  company: z.string().min(1),
  branch: z.string().min(1),
  warehouse: z.string().min(1),
  shift: z.string().optional(),
  order_type: z.enum(["Counter", "Dine-in", "Takeaway", "Delivery"]).optional(),
  order_note: z.string().trim().max(120).optional(),
  items: z.array(line).min(1, "Add at least one item"),
  discount_amount: z.number().nonnegative("Discount cannot be negative").optional(),
  paid_amount: z.number().nonnegative("Paid amount cannot be negative"),
  payment_mode: z.enum(["Cash", "Card", "UPI", "Bank Transfer"]),
  idempotency_key: z.string().min(8),
});
export type PosInvoiceValues = z.infer<typeof posInvoiceSchema>;

export const purchaseReceiptSchema = z.object({
  company: z.string().min(1),
  branch: z.string().min(1),
  warehouse: z.string().min(1),
  supplier: z.string().min(1, "Supplier is required"),
  items: z.array(line).min(1, "Add at least one item"),
  idempotency_key: z.string().min(8),
});
export type PurchaseReceiptValues = z.infer<typeof purchaseReceiptSchema>;

export const posReturnSchema = z.object({
  company: z.string().min(1),
  branch: z.string().min(1),
  warehouse: z.string().min(1),
  invoice: z.string().min(1),
  reason: z.string().trim().min(3, "Enter a return reason"),
  items: z.array(line).min(1, "Add at least one item"),
  idempotency_key: z.string().min(8),
});
export type PosReturnValues = z.infer<typeof posReturnSchema>;
