import { test, expect, type Page } from "@playwright/test";
import { login, gridRows, openEditorDrawer, uniqueName } from "./helpers";

// Quick documents need no seeded account, so each test is self-contained.
async function fillQuickParty(page: Page, typeField: string) {
  await page.locator(typeField).selectOption("2");
  await page.locator("#client").fill(uniqueName("Walkin"));
  await page.locator("#clientPhone").fill("9999999999");
}

async function expectPaymentListed(page: Page, kind: "customer" | "distributor", search: string, method: string) {
  await page.goto(`/payments?kind=${kind}&q=${encodeURIComponent(search)}&source=regular`);
  const row = page.locator("tbody tr").filter({ hasText: /50\.00/ });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(method);
}

test.describe("payment method for amount paid on invoices and bills", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("invoice receipt keeps the chosen method and appears in payments", async ({ page }) => {
    const receipt = uniqueName("RCPT");
    await page.goto("/invoices");
    await openEditorDrawer(page);
    await fillQuickParty(page, "#invoiceType");

    const row = gridRows(page).first();
    await row.locator('input[list="invoice-items"]').fill(uniqueName("PayItem"));
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("1");
    await nums.nth(1).fill("100");

    await expect(page.locator("#payMethod")).toHaveValue("1");
    await page.locator("#amountPaid").fill("50");
    await page.locator("#payMethod").selectOption({ label: "Cheque" });
    await page.locator("#receiptNo").fill(receipt);
    await page.getByRole("button", { name: /Save invoice/ }).click();
    await expect(page.getByText(/Invoice #\d+ saved/)).toBeVisible();

    await expectPaymentListed(page, "customer", receipt, "Cheque");
  });

  test("bill payment keeps the chosen method and appears in payments", async ({ page }) => {
    const memo = uniqueName("BillPay");
    await page.goto("/bills");
    await openEditorDrawer(page);
    await fillQuickParty(page, "#billType");
    await page.locator("#billNumber").fill(uniqueName("PM"));

    const row = gridRows(page).first();
    await row.locator('input[list="bill-items"]').fill(uniqueName("PayItem"));
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("1");
    await nums.nth(2).fill("100");

    await expect(page.locator("#payMethod")).toHaveValue("1");
    await page.locator("#amountPaid").fill("50");
    await page.locator("#payMethod").selectOption({ label: "Net banking" });
    await page.locator("#memo").fill(memo);
    await page.getByRole("button", { name: /Save bill/ }).click();
    await expect(page.getByText(/Bill .+ saved/)).toBeVisible();

    await expectPaymentListed(page, "distributor", memo, "Net banking");
  });
});
