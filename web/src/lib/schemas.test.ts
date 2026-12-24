import { describe, expect, it } from "vitest";
import { loginSchema, posInvoiceSchema, posReturnSchema, purchaseReceiptSchema } from "./schemas";

describe("loginSchema", () => {
  it("requires both fields", () => {
    expect(loginSchema.safeParse({ username: "", password: "" }).success).toBe(false);
  });

  it("trims the username", () => {
    const result = loginSchema.parse({ username: "  admin  ", password: "secret" });
    expect(result.username).toBe("admin");
  });
});

describe("transaction schemas", () => {
  const line = { product: "Milk", qty: 2, rate: 10 };
  const key = "12345678-1234-1234-1234-123456789012";
  const scope = { company: "XIII Demo", branch: "Main", warehouse: "Main - XIII Demo" };

  it("rejects zero and negative quantities", () => {
    const build = (qty: number) => ({
      ...scope,
      items: [{ ...line, qty }],
      paid_amount: 20,
      payment_mode: "Cash",
      idempotency_key: key,
    });
    expect(posInvoiceSchema.safeParse(build(0)).success).toBe(false);
    expect(posInvoiceSchema.safeParse(build(-1)).success).toBe(false);
    expect(posInvoiceSchema.safeParse(build(2)).success).toBe(true);
  });

  it("requires at least one item and a valid payment mode", () => {
    expect(
      posInvoiceSchema.safeParse({
        ...scope,
        items: [],
        paid_amount: 0,
        payment_mode: "Cash",
        idempotency_key: key,
      }).success,
    ).toBe(false);
    expect(
      posInvoiceSchema.safeParse({
        ...scope,
        items: [line],
        paid_amount: 0,
        payment_mode: "Crypto",
        idempotency_key: key,
      }).success,
    ).toBe(false);
  });

  it("requires supplier for purchases and a reason for returns", () => {
    expect(purchaseReceiptSchema.safeParse({ ...scope, items: [line], idempotency_key: key }).success).toBe(false);
    expect(
      posReturnSchema.safeParse({ ...scope, invoice: "POS-1", reason: "ab", items: [line], idempotency_key: key })
        .success,
    ).toBe(false);
    expect(
      posReturnSchema.safeParse({
        ...scope,
        invoice: "POS-1",
        reason: "Damaged goods",
        items: [line],
        idempotency_key: key,
      }).success,
    ).toBe(true);
  });
});
