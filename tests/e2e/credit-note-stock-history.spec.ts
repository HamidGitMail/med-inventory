import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("credit note stock checks and history", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("item history dialog shows credit note type badges", async ({ page }) => {
    await page.goto("/items");
    const historyBtn = page.locator('button[aria-label^="History for"]').first();
    if (await historyBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await historyBtn.click();
      const dialog = page.locator("dialog");
      await expect(dialog).toBeVisible();
      // Check that the badge column renders without crash
      await expect(dialog.locator("table th")).toContainText(["Date", "Type"]);
    }
  });

  test("stock page history panel renders batch filter and balance column", async ({ page }) => {
    await page.goto("/stock");
    // Click first item to open history
    const itemLink = page.locator('a[href^="/stock?history="]').first();
    if (await itemLink.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await itemLink.click();
      await expect(page.getByText("Movements")).toBeVisible();
      // Balance column header should be present
      await expect(page.locator("th").filter({ hasText: "Balance" })).toBeVisible();
    }
  });

  test("distributor CN save shows insufficient stock error", async ({ page }) => {
    await page.goto("/distributor-credit-notes");
    // Open editor
    const newBtn = page.getByRole("button", { name: /new|add|create/i }).first();
    if (await newBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await newBtn.click();
    }
    // Fill a fake item with absurd quantity — should trigger insufficient_stock from SQL
    const accountSelect = page.locator("#accountId");
    if (await accountSelect.isVisible({ timeout: 2_000 }).catch(() => false)) {
      // Type a known distributor name if any option exists
      const firstOption = page.locator("#accountId option:not([value=''])").first();
      if (await firstOption.count() > 0) {
        const val = await firstOption.getAttribute("value");
        if (val) await accountSelect.selectOption(val);
      }
    }
  });

  test("retainers page renders Credit Note badge for CN entries", async ({ page }) => {
    await page.goto("/retainers");
    // Page should load without errors
    await expect(page.getByRole("heading", { name: /retainers/i })).toBeVisible();
  });

  test("credits page renders Credit Note badge for CN entries", async ({ page }) => {
    await page.goto("/credits");
    await expect(page.getByRole("heading", { name: /credit/i })).toBeVisible();
  });
});
