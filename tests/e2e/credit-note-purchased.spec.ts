import { test, expect, type Page } from "@playwright/test";
import { gridRows, login, openEditorDrawer, uniqueName } from "./helpers";

async function pickCustomer(page: Page, name: string) {
  const picker = page.locator("#accountId");
  await picker.click();
  await picker.fill(name);
  await page.getByRole("listitem").filter({ hasText: name }).click();
}

async function createCustomer(page: Page, name: string) {
  await page.goto("/accounts?type=customer");
  await openEditorDrawer(page);
  await page.locator("#firstName").fill(name);
  await page.locator('form button[type="submit"]').filter({ hasText: /save|add|create/i }).last().click();
  await expect(page.getByText(/saved|created|added/i).first()).toBeVisible();
}

/** A sale needs stock: a quick purchase bill creates the item and its batch. */
async function addStock(page: Page, item: string, batch: string) {
  await page.goto("/bills");
  await openEditorDrawer(page);
  await page.locator("#billType").selectOption("2");
  await page.locator("#client").fill("E2E supplier");
  await page.locator("#clientPhone").fill("9999000111");
  await page.locator("#billNumber").fill(uniqueName("RET"));
  const row = gridRows(page).first();
  await row.locator('input[list="bill-items"]').fill(item);
  await row.locator('input:not([type]), input[type="text"]').nth(1).fill(batch);
  const nums = row.locator('input[type="number"]');
  await nums.nth(0).fill("10");
  await nums.nth(2).fill("5"); // rate
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByText(/Bill .*saved/i).first()).toBeVisible();
}

async function sell(page: Page, customer: string, item: string, batch: string, qty: string) {
  await page.goto("/invoices");
  await openEditorDrawer(page);
  await pickCustomer(page, customer);
  const row = gridRows(page).first();
  await row.locator('input[list="invoice-items"]').fill(item);
  await expect(row.locator("select").first()).toHaveValue(batch);
  const nums = row.locator('input[type="number"]');
  await nums.nth(0).fill(qty);
  await nums.nth(1).fill("10");
  await page.getByRole("button", { name: "Save invoice" }).click();
  await expect(page.getByText(/Invoice .* saved/)).toBeVisible();
}

test.describe("customer credit note is limited to purchases", () => {
  test("offers only purchased items and caps the quantity", async ({ page }) => {
    test.setTimeout(180_000);
    // Keep the first-visit "Walk me" popup from covering buttons on slow dev compiles.
    await page.addInitScript(() => localStorage.setItem("hb-guide-dismissed", JSON.stringify(["/login", "/dashboard", "/accounts", "/items", "/bills", "/invoices", "/credit-notes"])));
    await login(page);
    const customer = uniqueName("Buyer");
    const item = uniqueName("Returnable");
    await createCustomer(page, customer);
    await addStock(page, item, "B1");
    await sell(page, customer, item, "B1", "2");

    await page.goto("/credit-notes");
    await openEditorDrawer(page);
    await pickCustomer(page, customer);
    await expect(page.locator("#cn-item-options option")).toHaveCount(1);

    const row = gridRows(page).first();
    const save = page.getByRole("button", { name: /Save credit note/ });
    await row.locator('input[list="cn-item-options"]').fill("Never Bought");
    await expect(page.getByText("This customer has not purchased this item and batch.")).toBeVisible();
    await expect(save).toBeDisabled();

    await row.locator('input[list="cn-item-options"]').fill(item);
    await expect(row.getByLabel("Batch for line 1")).toHaveValue("B1");
    const qty = row.locator('input[type="number"]').first();
    await qty.fill("3");
    await expect(page.getByText("Only 2 can be returned (purchased 2).")).toBeVisible();
    await expect(save).toBeDisabled();

    await qty.fill("2");
    await save.click();
    await expect(page.getByText(/Credit note #\d+ saved/)).toBeVisible();

    // Everything has been returned, so nothing is offered any more.
    await page.goto("/credit-notes");
    await openEditorDrawer(page);
    await pickCustomer(page, customer);
    await gridRows(page).first().locator('input[list="cn-item-options"]').fill(item);
    await expect(page.getByText("This customer has not purchased this item and batch.").or(page.getByText("Already fully returned."))).toBeVisible();
    await expect(page.locator("#cn-item-options option")).toHaveCount(0);
  });
});
