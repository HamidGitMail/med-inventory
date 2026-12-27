import { test, expect } from "@playwright/test";
import { login, gridRows, openEditorDrawer } from "./helpers";

test.describe("calculations and data scenarios", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("invoice: line math, multi-line totals, balance, manual mode", async ({ page }) => {
    await page.goto("/invoices");
    await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
    await openEditorDrawer(page);

    const row = gridRows(page).first();
    await row.locator('input[list="invoice-items"]').fill("Paracetamol 500mg");
    await page.waitForTimeout(500);
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("2");
    await nums.nth(1).fill("100");
    await nums.nth(3).fill("10"); // discount lowers the rate
    await nums.nth(4).fill("12");
    await expect(nums.nth(1)).toHaveValue("90");
    await page.waitForTimeout(200);

    await expect(row).toContainText("201.60");
    const totals = page.locator("dl").filter({ hasText: "Invoice amount" });
    await expect(totals).toContainText("180.00");
    await expect(totals).toContainText("21.60");
    await expect(totals).toContainText("20.00");
    await expect(totals).toContainText("201.60");

    await page.locator("#amountPaid").fill("50");
    await expect(totals).toContainText("151.60");

    await page.getByRole("button", { name: "Add line" }).click();
    const row2 = gridRows(page).nth(1);
    await row2.locator('input[list="invoice-items"]').fill("ORS Powder");
    await page.waitForTimeout(500);
    const nums2 = row2.locator('input[type="number"]');
    await nums2.nth(0).fill("3");
    await nums2.nth(1).fill("50");
    await nums2.nth(3).fill("0");
    await nums2.nth(4).fill("5");
    await page.waitForTimeout(200);
    await expect(row2).toContainText("157.50");
    await expect(totals).toContainText("330.00");
    await expect(totals).toContainText("29.10");
    await expect(totals).toContainText("359.10");
    await expect(totals).toContainText("309.10");

    await page.locator("#invoiceType").selectOption("3");
    await expect(page.locator('input[list="invoice-items"]')).toHaveCount(0);
    await page.locator("#amount").fill("1000");
    await page.locator("#markup").fill("10");
    await page.locator("#discountPct").fill("5");
    await expect(totals).toContainText("1,000.00");
    await expect(totals).toContainText("100.00");
    await expect(totals).toContainText("55.00");
    await expect(totals).toContainText("1,045.00");
    await expect(totals).toContainText("995.00");
  });

  test("bill: line math with free qty, totals, balance, manual mode", async ({ page }) => {
    await page.goto("/bills");
    await expect(page.getByRole("heading", { name: "Bills" })).toBeVisible();
    await openEditorDrawer(page);

    const row = gridRows(page).first();
    await row.locator('input[list="bill-items"]').fill("Amoxicillin 250mg");
    await page.waitForTimeout(500);
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("10");
    await nums.nth(1).fill("120");
    await nums.nth(2).fill("80");
    await nums.nth(3).fill("5");
    await nums.nth(4).fill("12");
    await nums.nth(5).fill("2");

    await expect(nums.nth(2)).toHaveValue("114");
    await expect(row).toContainText("1,021.44");
    const totals = page.locator("div").filter({ hasText: "Bill amount" }).filter({ hasText: "Subtotal" }).last();
    await expect(totals).toContainText("912.00");
    await expect(totals).toContainText("109.44");
    await expect(totals).toContainText("48.00");
    await expect(totals).toContainText("1,021.44");

    await page.locator("#amountPaid").fill("100");
    await expect(totals).toContainText("921.44");

    await page.locator("#billType").selectOption("3");
    await page.locator("#amount").fill("2000");
    await page.locator("#markup").fill("5");
    await page.locator("#discountPct").fill("2");
    await expect(totals).toContainText("2,000.00");
    await expect(totals).toContainText("100.00");
    await expect(totals).toContainText("42.00");
    await expect(totals).toContainText("2,058.00");
    await expect(totals).toContainText("1,958.00");
  });

  test("customer credit note: line math and totals", async ({ page }) => {
    await page.goto("/credit-notes");
    await expect(page.getByRole("heading", { name: "Customer credit notes" })).toBeVisible();
    await openEditorDrawer(page);

    const row = gridRows(page).first();
    await row.locator('input[list="cn-item-options"]').fill("Cetirizine 10mg");
    await page.waitForTimeout(200);
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("4");
    await nums.nth(1).fill("25");
    await nums.nth(2).fill("10");
    await nums.nth(3).fill("12");
    await expect(row).toContainText("100.80");
    const totals = page.locator("div").filter({ hasText: "Credit note amount" }).filter({ hasText: "Subtotal" }).last();
    await expect(totals).toContainText("100.00");
    await expect(totals).toContainText("12.00");
    await expect(totals).toContainText("11.20");
    await expect(totals).toContainText("100.80");

    await page.getByRole("button", { name: "Add line" }).click();
    const row2 = gridRows(page).nth(1);
    await row2.locator('input[list="cn-item-options"]').fill("ORS Powder");
    const nums2 = row2.locator('input[type="number"]');
    await nums2.nth(0).fill("2");
    await nums2.nth(1).fill("50");
    await nums2.nth(2).fill("0");
    await nums2.nth(3).fill("0");
    await expect(row2).toContainText("100.00");
    await expect(totals).toContainText("200.00");
    await expect(totals).toContainText("200.80");
  });

  test("distributor credit note: line math and totals", async ({ page }) => {
    await page.goto("/distributor-credit-notes");
    await expect(page.getByRole("heading", { name: "Distributor credit notes" })).toBeVisible();
    await openEditorDrawer(page);

    const row = gridRows(page).first();
    await row.locator('input[list="dcn-item-options"]').fill("Amoxicillin 250mg");
    await page.waitForTimeout(200);
    const nums = row.locator('input[type="number"]');
    await nums.nth(0).fill("5");
    await nums.nth(1).fill("80");
    await nums.nth(2).fill("0");
    await nums.nth(3).fill("12");
    await expect(row).toContainText("448.00");
    const totals = page.locator("div").filter({ hasText: "Credit note amount" }).filter({ hasText: "Subtotal" }).last();
    await expect(totals).toContainText("400.00");
    await expect(totals).toContainText("48.00");
    await expect(totals).toContainText("448.00");
  });

  test("payment: allocation math and split validation", async ({ page }) => {
    await page.goto("/accounts");
    await openEditorDrawer(page);
    const first = `PayCust${Date.now()}`;
    await page.getByLabel("First name").fill(first);
    await page.getByLabel("Last name").fill("E2E");
    await page.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByText("Account added")).toBeVisible();

    await page.goto("/invoices");
    await openEditorDrawer(page);
    const accountSelect = page.locator("#accountId");
    const value = await accountSelect.locator("option", { hasText: first }).first().getAttribute("value");
    await accountSelect.selectOption(value!);
    await page.locator("#invoiceType").selectOption("3");
    await page.locator("#amount").fill("500");
    await page.locator("#markup").fill("0");
    await page.locator("#discountPct").fill("0");
    await page.getByRole("button", { name: "Save invoice" }).click();
    await expect(page.getByText(/Invoice .* saved/)).toBeVisible();

    await page.goto("/payments?kind=customer");
    await openEditorDrawer(page);
    const payAccount = page.locator("#accountId");
    const payValue = await payAccount.locator("option", { hasText: first }).first().getAttribute("value");
    await payAccount.selectOption(payValue!);
    const allocRow = page.locator("tbody tr").filter({ hasText: "#" }).first();
    await expect(allocRow).toBeVisible();
    await page.locator("#amount").fill("200");
    const applyInput = allocRow.locator('input[type="number"]');
    await applyInput.fill("200");
    await applyInput.blur();
    await expect(applyInput).toHaveValue("200");
    const totalsBox = page.locator('[data-guide="payments-totals-save"]');
    await expect(totalsBox).toContainText("Allocated");
    await expect(totalsBox).toContainText("200.00");
    await expect(totalsBox).toContainText("0.00");

    // Over-allocation: allocated 200 > amount 100 => negative unallocated and warning
    await page.locator("#amount").fill("100");
    await page.locator("#amount").blur();
    await expect(page.locator("p[role='alert']", { hasText: "Allocation exceeds the payment amount" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save payment" })).toBeDisabled();
    await expect(totalsBox).toContainText("Allocated");

    // Fix allocation and test split
    await page.locator("#amount").fill("200");
    await page.locator("#amount").blur();
    await page.getByLabel("Split across payment methods").check();
    const splitAmount = page.locator('input[placeholder="Amount"]');
    await splitAmount.fill("50");
    await expect(page.getByText(/Split total/)).toBeVisible();
    await splitAmount.fill("200");
    await expect(page.getByText(/Split total/)).toHaveCount(0);
  });

  test("retainer and credit balance effects", async ({ page }) => {
    await page.goto("/accounts");
    await openEditorDrawer(page);
    const first = `RetCust${Date.now()}`;
    await page.getByLabel("First name").fill(first);
    await page.getByLabel("Last name").fill("E2E");
    await page.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByText("Account added")).toBeVisible();

    await page.goto("/retainers?new=1");
    await openEditorDrawer(page);
    await page.locator("#kind").selectOption("RECEIVE");
    const retAccount = page.locator("#accountId");
    const retValue = await retAccount.locator("option", { hasText: first }).first().getAttribute("value");
    await retAccount.selectOption(retValue!);
    await page.locator("#amount").fill("300");
    await page.locator("#amount").blur();
    const retTotals = page.locator('[data-guide="retainers-save"]');
    await expect(retTotals).toContainText("300.00 credited");
    await page.locator("#kind").selectOption("REFUND");
    await expect(retTotals).toContainText("300.00 debited");

    await page.goto("/credits?new=1");
    await openEditorDrawer(page);
    await page.locator("#kind").selectOption("RECEIVE");
    await page.locator("#accountId").selectOption({ index: 1 });
    await page.locator("#amount").fill("150");
    await page.locator("#amount").blur();
    const creditTotals = page.locator('[data-guide="credits-save"]');
    await expect(creditTotals).toContainText("150.00 credited");
    await page.locator("#kind").selectOption("REFUND");
    await expect(creditTotals).toContainText("150.00 debited");
  });

  test("stock reconcile auto-calculates units from pack", async ({ page }) => {
    await page.goto("/stock");
    await expect(page.getByRole("heading", { level: 1, name: "Stock" })).toBeVisible();
    await openEditorDrawer(page);
    await page.locator("#itemId").selectOption({ label: "Paracetamol 500mg" });
    await page.locator("#newQty").fill("3");
    await expect(page.locator("#newUnits")).toHaveValue("30");
    await page.locator("#newQty").fill("1.5");
    await expect(page.locator("#newUnits")).toHaveValue("15");
  });

  test("invoice: zero-tax discount-only, full payment, overpayment and discount validation", async ({ page }) => {
    await page.goto("/invoices");
    await openEditorDrawer(page);
    await page.locator("#accountId").selectOption({ index: 1 });
    await page.locator("#invoiceType").selectOption("3");
    await page.locator("#amount").fill("1000");
    await page.locator("#markup").fill("0");
    await page.locator("#discountPct").fill("10");

    const totals = page.locator("dl").filter({ hasText: "Invoice amount" });
    await expect(totals).toContainText("1,000.00");
    await expect(totals).toContainText("100.00");
    await expect(totals).toContainText("900.00");

    await page.locator("#amountPaid").fill("900");
    await expect(totals.locator("dd").last()).toContainText("0.00");
    await page.locator("#amountPaid").fill("1000");
    await expect(totals.locator("dd").last()).toContainText("-100.00");

    await page.locator("#discountPct").fill("101");
    await page.locator("#discountPct").blur();
    await expect(page.getByText("Discount must be 0-100")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save invoice" })).toBeDisabled();
  });
});

