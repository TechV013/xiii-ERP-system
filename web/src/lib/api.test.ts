import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, login, method, newIdempotencyKey } from "./api";

const ok = (body: unknown, init: ResponseInit = {}) =>
	new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" }, ...init });

describe("Frappe API client", () => {
	beforeEach(() => {
		document.cookie = "X-CSRFToken=test-token; path=/";
	});

	it("sends CSRF and unwraps a successful method response", async () => {
		const fetchMock = vi.fn().mockResolvedValue(ok({ message: { ok: true, data: { name: "POS-1" } } }));
		vi.stubGlobal("fetch", fetchMock);

		const result = await method<{ name: string }>("xiii_retail.api.ping", { value: 1 });

		expect(result).toEqual({ name: "POS-1" });
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("/api/method/xiii_retail.api.ping");
		expect(init.method).toBe("POST");
		expect((init.headers as Record<string, string>)["X-CSRFToken"]).toBe("test-token");
		expect(JSON.parse(init.body as string)).toEqual({ value: 1 });
	});

	it("surfaces Frappe validation messages as ApiError", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				ok(
					{
						exception: "ValidationError",
						_server_messages: JSON.stringify([JSON.stringify({ message: "Insufficient stock" })]),
					},
					{ status: 400 },
				),
			),
		);

		await expect(method("xiii_retail.api.create_pos_invoice", {})).rejects.toMatchObject({
			name: "ApiError",
			status: 400,
			message: "Insufficient stock",
		});
	});

	it("encodes login credentials as a form body", async () => {
		const fetchMock = vi.fn().mockResolvedValue(ok({ message: "Logged In" }));
		vi.stubGlobal("fetch", fetchMock);

		await login("admin", "p@ss word");

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("/api/method/login");
		expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/x-www-form-urlencoded");
		expect(String(init.body)).toBe("usr=admin&pwd=p%40ss+word");
	});

	it("throws ApiError when login is rejected", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ message: "Invalid credentials" }, { status: 401 })));
		await expect(login("admin", "wrong")).rejects.toBeInstanceOf(ApiError);
	});

	it("generates unique idempotency keys", () => {
		const first = newIdempotencyKey();
		expect(first.length).toBeGreaterThan(8);
		expect(first).not.toBe(newIdempotencyKey());
	});
});
