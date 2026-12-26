import { test, expect, type Page } from "@playwright/test";
import { login, openEditorDrawer, uniqueName } from "./helpers";

test.describe("insights history item search", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/history");
  });

  test("item tab offers a searchable dropdown of items", async ({ page }) => {
    const picker = page.locator("#history-item");
    await picker.click();
    const options = picker.locator("xpath=..").locator("li");
    await expect(options.first()).not.toHaveText("No matches");

    // The first text node of an option is the item name; the pack sits in a span.
    const name = await options.first().evaluate((li) => li.firstChild?.textContent ?? "");
    await picker.fill(name.slice(0, 3).toLowerCase());
    await expect(options.filter({ hasText: name }).first()).toBeVisible();

    await picker.fill("no-such-item-zzz");
    await expect(options).toHaveText(["No matches"]);

    // Picking an item loads its history without a separate Search button.
    await picker.fill(name);
    await options.filter({ hasText: name }).first().click();
    await expect(picker).toHaveValue(name);
    await expect(page.getByText("Select an item to view its history.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);

    // Clicking the box again reopens the full list.
    await picker.click();
    await expect(options.first()).toBeVisible();
  });
});

test.describe("insights history printing", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    // Keep the print dialog from blocking the browser.
    await page.context().addInitScript(() => { window.print = () => {}; });
  });

  const printLink = (page: Page) => page.getByRole("link", { name: "Print / PDF" });

  async function openPrint(page: Page) {
    const [sheet] = await Promise.all([page.waitForEvent("popup"), printLink(page).click()]);
    await sheet.waitForLoadState();
    return sheet;
  }

  test("an item's history can be printed", async ({ page }) => {
    await page.goto("/history");
    await expect(printLink(page)).toHaveCount(0);

    const picker = page.locator("#history-item");
    await picker.click();
    const option = picker.locator("xpath=..").locator("li").first();
    await expect(option).not.toHaveText("No matches");
    const name = await option.evaluate((li) => li.firstChild?.textContent ?? "");
    await option.click();

    const sheet = await openPrint(page);
    await expect(sheet.getByRole("heading", { name: "Item history" })).toBeVisible();
    await expect(sheet.locator(".meta")).toContainText(name);
    await expect(sheet.getByRole("columnheader", { name: "Batch" })).toBeVisible();
  });

  for (const [tab, title] of [["Customer", "Customer ledger"], ["Distributor", "Distributor ledger"]] as const) {
    test(`a ${tab.toLowerCase()} ledger can be printed`, async ({ page }) => {
      // The seed has no accounts, so create the one to print.
      const first = uniqueName(tab);
      await page.goto("/accounts");
      await openEditorDrawer(page);
      await page.locator("label").filter({ hasText: new RegExp(`^${tab}$`) }).click();
      await page.locator("#firstName").fill(first);
      await page.locator("#openingBalance").fill("125");
      await page.getByRole("button", { name: "Add account" }).click();
      await expect(page.getByText("Account added")).toBeVisible();

      await page.goto("/history");
      await page.getByRole("button", { name: tab, exact: true }).click();
      await expect(printLink(page)).toHaveCount(0);

      const select = page.locator("select").filter({ hasText: `Select ${tab.toLowerCase()}` });
      const option = select.locator("option").filter({ hasText: first });
      await select.selectOption((await option.getAttribute("value"))!);

      const sheet = await openPrint(page);
      await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
      await expect(sheet.locator(".meta")).toContainText(first);
      await expect(sheet.locator("tbody tr").filter({ hasText: "Opening Balance" })).toContainText("125.00");
    });
  }

  test("bad print requests are rejected", async ({ page }) => {
    for (const [query, status] of [["kind=item", 400], ["kind=customer", 400], ["kind=nope", 400], ["kind=customer&id=missing", 404]] as const) {
      expect((await page.request.get(`/api/print/history?${query}`)).status(), query).toBe(status);
    }
  });
});
