import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("other modules render", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("payments page shows kind switch and form", async ({ page }) => {
    await page.goto("/payments");
    await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Customer receipts" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Distributor payments" })).toBeVisible();
  });

  test("reports page shows view tabs", async ({ page }) => {
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Item sales" })).toBeVisible();
  });

  test("data transfer page renders", async ({ page }) => {
    await page.goto("/data-transfer");
    await expect(page.getByRole("heading", { name: "Data transfer" })).toBeVisible();
  });

  test("day close page renders", async ({ page }) => {
    await page.goto("/day-close");
    await expect(page.getByRole("heading", { name: "Day close" })).toBeVisible();
  });
});
