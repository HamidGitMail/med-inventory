import { test, expect } from "@playwright/test";
import { login, customItemLabel, expectGridLine, expectGridColumns, gridLineItemsTable, gridRows, openEditorDrawer } from "./helpers";

test.describe("credit note forms - line items grid", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("customer credit note uses grid line items like bills/invoices", async ({ page }) => {
    await page.goto("/credit-notes");
    await expect(page.getByRole("heading", { name: "Customer credit notes" })).toBeVisible();
    await openEditorDrawer(page);

    await expect(page.getByText("Returned items")).toBeVisible();
    await expectGridLine(page);

    const table = gridLineItemsTable(page);
    const itemLabel = await customItemLabel(page);
    await expectGridColumns(page, ["#", `${itemLabel} *`, "Batch", "Qty *", "Rate / MRP", "Disc%", "GST%", "Amount"], table);

    const rows = gridRows(page);
    await expect(rows.first()).toBeVisible();
    await expect(rows.first().locator('input[list="cn-item-options"]')).toBeVisible();

    await page.getByRole("button", { name: "Add line" }).click();
    await expect(rows).toHaveCount(2);

    const row = rows.first();
    await row.locator('input[list="cn-item-options"]').fill("Test Item");
    const numberInputs = row.locator('input[type="number"]');
    await numberInputs.nth(0).fill("2");
    await numberInputs.nth(1).fill("100");
    await numberInputs.nth(2).fill("0");
    await numberInputs.nth(3).fill("10");
    await expect(row.locator("td").nth(7)).toContainText("220");

    await rows.nth(1).getByRole("button", { name: /Remove line/ }).click();
    await expect(rows).toHaveCount(1);
  });

  test("customer credit note shows line validation on blur", async ({ page }) => {
    await page.goto("/credit-notes");
    await openEditorDrawer(page);
    await expectGridLine(page);

    const row = gridLineItemsTable(page).locator("tbody tr").first();
    const itemInput = row.locator('input[list="cn-item-options"]');
    await itemInput.click();
    await itemInput.blur();

    // form is invalid when required fields/lines are invalid
    const itemLabel = await customItemLabel(page);
    await expect(page.getByText(`${itemLabel} is required.`)).toBeVisible();
    await expect(page.getByRole("button", { name: /Save credit note/ })).toBeDisabled();
  });

  test("distributor credit note uses grid line items like bills/invoices", async ({ page }) => {
    await page.goto("/distributor-credit-notes");
    await expect(page.getByRole("heading", { name: "Distributor credit notes" })).toBeVisible();
    await openEditorDrawer(page);

    await expect(page.getByText("Returned items")).toBeVisible();
    await expectGridLine(page);

    const table = gridLineItemsTable(page);
    const itemLabel = await customItemLabel(page);
    await expectGridColumns(page, ["#", `${itemLabel} *`, "Batch", "Qty *", "Pack", "Expiry", "Rate", "Disc%", "GST%", "Amount"], table);

    const row = gridRows(page).first();
    await expect(row).toBeVisible();
    await row.locator('input[list="dcn-item-options"]').fill("Test Item");
    const numberInputs = row.locator('input[type="number"]');
    await numberInputs.nth(0).fill("2");
    await numberInputs.nth(1).fill("50");
    await numberInputs.nth(2).fill("0");
    await numberInputs.nth(3).fill("0");
    // amount = 2 * 50 = 100
    await expect(row.locator("td").nth(9)).toContainText("100");

    await page.getByRole("button", { name: "Add line" }).click();
    await expect(gridRows(page)).toHaveCount(2);
  });

  test("distributor credit note validates required fields and line errors", async ({ page }) => {
    await page.goto("/distributor-credit-notes");
    await openEditorDrawer(page);
    await expectGridLine(page);

    const save = page.getByRole("button", { name: /Save credit note/ });
    await expect(save).toBeDisabled();

    // touch line to reveal line error
    const row = gridLineItemsTable(page).locator("tbody tr").first();
    const itemInput = row.locator('input[list="dcn-item-options"]');
    await itemInput.click();
    await itemInput.blur();
    const itemLabel = await customItemLabel(page);
    await expect(page.getByText(`${itemLabel} is required.`)).toBeVisible();

    // required form fields show errors (validateOnMount + touched after interaction)
    const noteNumber = page.locator('input[name="noteNumber"]');
    await noteNumber.fill("");
    await noteNumber.blur();
    await expect(page.getByText("Note number is required")).toBeVisible();
    await expect(save).toBeDisabled();
  });
});
