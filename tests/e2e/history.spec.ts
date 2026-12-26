import { test, expect } from "@playwright/test";
import { login, uniqueName, openEditorDrawer } from "./helpers";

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

test.describe("insights history print", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/history");
  });

  test("item history has a print view", async ({ page }) => {
    const print = page.getByRole("link", { name: "Print", exact: true });
    await expect(print).toHaveCount(0);

    const picker = page.locator("#history-item");
    await picker.click();
    const option = picker.locator("xpath=..").locator("li").first();
    await expect(option).not.toHaveText("No matches");
    const name = await option.evaluate((li) => li.firstChild?.textContent ?? "");
    await option.click();

    const href = await print.getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    expect(html).toContain("<h2>Item history</h2>");
    expect(html).toContain("window.print()");
    expect(new URL(href!, page.url()).searchParams.get("name")).toBe(name);
  });

  for (const kind of ["Customer", "Distributor"] as const) {
    test(`${kind.toLowerCase()} ledger has a print view`, async ({ page }) => {
      // The seed has no accounts, so create the one whose ledger is printed.
      const first = uniqueName(kind);
      await page.goto("/accounts");
      await openEditorDrawer(page);
      await page.locator("label").filter({ has: page.locator(`input[name="type"][value="${kind.toUpperCase()}"]`) }).click();
      await page.getByLabel(/^Name/).fill(first);
      await page.getByLabel("Mobile").fill("9" + String(Date.now()).slice(-9));
      await page.getByRole("button", { name: "Add account" }).click();
      await expect(page.getByText("Account added")).toBeVisible();

      await page.goto("/history");
      await page.getByRole("button", { name: kind, exact: true }).click();
      const print = page.getByRole("link", { name: "Print", exact: true });
      await expect(print).toHaveCount(0);

      const select = page.locator("select").filter({ hasText: `Select ${kind.toLowerCase()}...` });
      const option = select.locator("option", { hasText: first });
      await expect(option).toBeAttached();
      await select.selectOption((await option.getAttribute("value"))!);

      const [popup] = await Promise.all([page.waitForEvent("popup"), print.click()]);
      await expect(popup.getByRole("heading", { name: `${kind} ledger` })).toBeVisible();
      await expect(popup.getByText(first)).toBeVisible();
      await expect(popup.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
    });
  }

  test("print view rejects bad requests", async ({ page }) => {
    for (const [query, status] of [
      ["type=item", 400],
      ["type=customer", 400],
      ["type=nope", 400],
      ["type=customer&id=no-such-account", 404],
    ] as const) {
      const response = await page.request.get(`/api/print/history?${query}`);
      expect(response.status(), query).toBe(status);
    }
  });
});
