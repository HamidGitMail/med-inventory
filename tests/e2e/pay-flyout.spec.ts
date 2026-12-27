import { test, expect, type Page } from "@playwright/test";
import { login, gridRows, openEditorDrawer, uniqueName } from "./helpers";

// Quick documents need no seeded account, and use the walk-in accounts that the
// account list hides — the harder case for preselection.
async function fillQuickDocument(page: Page, typeField: string, itemList: string, rateIndex: number) {
  await openEditorDrawer(page);
  await page.locator(typeField).selectOption("2");
  await page.locator("#client").fill(uniqueName("Walkin"));
  await page.locator("#clientPhone").fill("9999999999");
  const row = gridRows(page).first();
  await row.locator(`input[list="${itemList}"]`).fill(uniqueName("FlyItem"));
  const nums = row.locator('input[type="number"]');
  await nums.nth(0).fill("1");
  await nums.nth(rateIndex).fill("100");
}

async function expectPaymentFlyout(page: Page, kind: "customer" | "distributor", docNumber: string) {
  await expect(page).toHaveURL(new RegExp(`/payments\\?kind=${kind}&account=.+&doc=.+&new=1`));
  await expect(page.getByRole("button", { name: /Save payment/ })).toBeVisible();
  await expect(page.locator("#accountId")).not.toHaveValue("");
  await expect(page.getByLabel(`Apply to ${docNumber}`, { exact: true })).toHaveValue("100");
  await expect(page.locator("#amount")).toHaveValue("100");
}

test.describe("Pay opens the payment flyout", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("from an invoice, with the customer and invoice preselected", async ({ page }) => {
    await page.goto("/invoices");
    await fillQuickDocument(page, "#invoiceType", "invoice-items", 1);
    await page.getByRole("button", { name: /Save invoice/ }).click();
    const saved = page.getByText(/Invoice #\d+ saved/);
    await expect(saved).toBeVisible();
    const number = (await saved.innerText()).match(/#(\d+)/)![1];

    await page.goto("/invoices");
    await page.getByTitle(`Receive payment for invoice #${number}`, { exact: true }).click();
    await expectPaymentFlyout(page, "customer", number);
  });

  test("from a bill, with the distributor and bill preselected", async ({ page }) => {
    const number = uniqueName("FLY").toUpperCase();
    await page.goto("/bills");
    await fillQuickDocument(page, "#billType", "bill-items", 2);
    await page.locator("#billNumber").fill(number);
    await page.getByRole("button", { name: /Save bill/ }).click();
    await expect(page.getByText(/Bill .+ saved/)).toBeVisible();

    await page.goto("/bills");
    await page.getByTitle(`Pay bill #${number}`, { exact: true }).click();
    await expectPaymentFlyout(page, "distributor", number);
  });
});
