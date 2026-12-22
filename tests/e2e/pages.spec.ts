import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

type Route = { path: string; heading: string | RegExp };

const routes: Route[] = [
  { path: "/dashboard", heading: /Welcome back|Good (morning|afternoon|evening)/i },
  { path: "/items", heading: /Items|Medicines/ },
  { path: "/groups", heading: "Groups" },
  { path: "/accounts", heading: "Accounts" },
  { path: "/invoices", heading: "Invoices" },
  { path: "/credit-notes", heading: "Customer credit notes" },
  { path: "/bills", heading: "Bills" },
  { path: "/distributor-credit-notes", heading: "Distributor credit notes" },
  { path: "/stock", heading: /Stock/ },
  { path: "/payments", heading: "Payments" },
  { path: "/retainers", heading: "Retainers" },
  { path: "/credits", heading: "Credits" },
  { path: "/expenses", heading: "Expenses" },
  { path: "/day-close", heading: "Day close" },
  { path: "/reports", heading: "Reports" },
  { path: "/labels", heading: "Labels" },
  { path: "/data-transfer", heading: "Data transfer" },
  { path: "/users", heading: "Users" },
  { path: "/settings", heading: "Settings" },
  { path: "/search", heading: "Search" },
  { path: "/account", heading: "My account" },
];

const superRoutes: Route[] = [
  { path: "/admin", heading: "Shops" },
  { path: "/roles", heading: "Roles" },
];

async function expectRouteToRender(page: Page, route: Route) {
  const response = await page.goto(route.path);
  expect(response?.ok(), `HTTP status for ${route.path}`).toBeTruthy();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: route.heading }).first()).toBeVisible();
  await expect(page.locator("text=Application error")).toHaveCount(0);
  await expect(page.locator("text=Unhandled Runtime Error")).toHaveCount(0);
}

test.describe("core pages render", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  for (const route of routes) {
    test(`GET ${route.path}`, async ({ page }) => {
      await expectRouteToRender(page, route);
    });
  }
});

test.describe("super-admin pages render", () => {
  test.beforeEach(async ({ page }) => {
    await login(
      page,
      process.env.E2E_SUPER_LOGIN || "superadmin",
      process.env.E2E_SUPER_PASSWORD || "superadmin123",
    );
  });

  for (const route of superRoutes) {
    test(`GET ${route.path}`, async ({ page }) => {
      await expectRouteToRender(page, route);
    });
  }
});
