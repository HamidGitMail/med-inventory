import { test, expect } from "@playwright/test";
import { login, expectGridLine, openEditorDrawer } from "./helpers";

test.describe("invoices and bills", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("invoice page has grid line items and key controls", async ({ page }) => {
    await page.goto("/invoices");
    await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
    await openEditorDrawer(page);
    await expectGridLine(page);
    await expect(page.getByRole("button", { name: "Add line" })).toBeVisible();
    await expect(page.locator("#accountId")).toBeVisible();
    await expect(page.getByRole("button", { name: /Save invoice/ })).toBeVisible();
  });

  test("bill page has grid line items and key controls", async ({ page }) => {
    await page.goto("/bills");
    await expect(page.getByRole("heading", { name: "Bills" })).toBeVisible();
    await openEditorDrawer(page);
    await expectGridLine(page);
    await expect(page.getByRole("button", { name: "Add line" })).toBeVisible();
    await expect(page.locator("#accountId")).toBeVisible();
    await expect(page.locator("#billNumber")).toBeVisible();
    await expect(page.getByRole("button", { name: /Save bill/ })).toBeVisible();
  });

  test("invoice validation blocks empty save", async ({ page }) => {
    await page.goto("/invoices");
    await openEditorDrawer(page);
    // The form validates on mount and disables submit until required fields are valid.
    await expect(page.getByRole("button", { name: /Save invoice/ })).toBeDisabled();
    await expect(page.getByText(/are required/i).first()).toBeVisible();
  });
});
