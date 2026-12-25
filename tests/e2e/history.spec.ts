import { test, expect } from "@playwright/test";
import { login } from "./helpers";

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
