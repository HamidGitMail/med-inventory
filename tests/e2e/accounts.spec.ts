import { test, expect } from "@playwright/test";
import { login, uniqueName, openEditorDrawer } from "./helpers";

test.describe("accounts", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("create a customer account", async ({ page }) => {
    const first = uniqueName("Cust");
    await page.goto("/accounts");
    await expect(page.getByRole("heading", { name: "Accounts" })).toBeVisible();
    await openEditorDrawer(page);

    await page.getByLabel("First name").fill(first);
    await page.getByLabel("Last name").fill("E2E");
    await page.getByLabel("Mobile").fill("9" + String(Date.now()).slice(-9));
    await page.getByRole("button", { name: "Add account" }).click();

    await expect(page.getByText("Account added")).toBeVisible();
    const search = page.locator('[data-guide="accounts-search"] input[name="q"]');
    await search.fill(first);
    await search.press("Enter");
    await expect(page.getByRole("link", { name: new RegExp(first) }).first()).toBeVisible();
  });

  test("shows validation for missing required fields", async ({ page }) => {
    await page.goto("/accounts");
    await openEditorDrawer(page);
    const save = page.getByRole("button", { name: "Add account" });
    await expect(save).toBeDisabled();

    // Errors are shown once a field is touched; the disabled button alone blocks submit.
    for (const label of ["First name", "Last name"]) {
      const input = page.getByLabel(label);
      await input.fill("x");
      await input.fill("");
      await input.blur();
    }
    await expect(page.getByText("First name is required")).toBeVisible();
    await expect(page.getByText("Last name is required")).toBeVisible();
    await expect(save).toBeDisabled();
  });
});
