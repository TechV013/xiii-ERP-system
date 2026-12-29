import { expect, test, type Page } from "@playwright/test";

async function mockGuestSession(page: Page) {
	await page.route("**/api/method/xiii_core.api.get_session_context", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				message: {
					ok: true,
					data: {
						user: "Guest",
						roles: [],
						read_only: true,
						companies: [],
						branches: {},
						features: {},
						default_company: null,
					},
				},
			}),
		});
	});
}

test("login form validates empty credentials in the browser", async ({ page }) => {
	await mockGuestSession(page);
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sign in to XIII" })).toBeVisible();

	await page.getByRole("button", { name: "Enter workspace" }).click();
	await expect(page.getByText("Username is required")).toBeVisible();
	await expect(page.getByText("Password is required")).toBeVisible();
});

test("login form displays the server rejection message", async ({ page }) => {
	await mockGuestSession(page);
	await page.route("**/api/method/login", async (route) => {
		await route.fulfill({
			status: 401,
			contentType: "application/json",
			body: JSON.stringify({ message: "Authentication failed" }),
		});
	});
	await page.goto("/");
	await page.getByLabel("Username").fill("admin");
	await page.getByLabel("Password", { exact: true }).fill("wrong");
	await page.getByRole("button", { name: "Enter workspace" }).click();

	await expect(page.getByText("Authentication failed")).toBeVisible();
});

test("a live bench session opens the workspace", async ({ page }) => {
	test.skip(process.env.E2E_LIVE !== "1", "Set E2E_LIVE=1 with a running bench to exercise real login");

	await page.goto("/");
	await page.getByLabel("Username").fill(process.env.E2E_USER ?? "Administrator");
	await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_PASSWORD ?? "admin");
	await page.getByRole("button", { name: "Enter workspace" }).click();

	await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
	await expect(
		page.getByText(/Scan or search items|Select a branch|No company assigned/),
	).toBeVisible();
});
