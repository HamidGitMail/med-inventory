import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("dashboard and search", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("dashboard shows KPIs and quick actions", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "New invoice" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Add item" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Record payment" })).toBeVisible();
    const kpis = page.locator('[data-guide="dashboard-kpis"]');
    const itemNavLabel = (await page.locator('a[href="/items"]').first().textContent())?.trim() || "Items";
    await expect(kpis.getByText(itemNavLabel, { exact: true })).toBeVisible();
    await expect(kpis.getByText("Accounts", { exact: true })).toBeVisible();
  });

  test("global search finds seeded records", async ({ page }) => {
    await page.goto("/search");
    await page.locator('main input[name="q"]').fill("Paracetamol");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByText("Paracetamol 500mg")).toBeVisible();
  });
});
