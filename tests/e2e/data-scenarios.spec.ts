import { test, expect, type Page } from "@playwright/test";
import { login, uniqueName, openEditorDrawer } from "./helpers";

function parseMoney(text: string | null, label?: RegExp) {
  const pattern = label
    ? new RegExp(`${label.source}\\s*([^\\d-]*)(-?[\\d,]+\\.\\d{2})`)
    : /([^\d-]*)(-?[\d,]+\.\d{2})/;
  const match = pattern.exec(text ?? "");
  if (!match) throw new Error(`Could not parse money from: ${text}`);
  return { currency: match[1].trim(), value: Number(match[2].replace(/,/g, "")) };
}

function formatMoney(value: number, currency = "Rs") {
  return `${currency} ${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function expensesLogTotal(page: Page) {
  return parseMoney(await page.locator("p", { hasText: "log total" }).textContent(), /log total/);
}

test.describe("data entry and cross-screen calculations", () => {
  test.describe.configure({ timeout: 120_000 });
  test.beforeEach(async ({ page }) => { await login(page); });

  test("expenses: code default rate fills log and updates log/report totals", async ({ page }) => {
    const name = uniqueName("E2E Expense");
    await page.goto("/expenses?tab=codes");
    const before = await expensesLogTotal(page);
    await openEditorDrawer(page);

    await page.locator("#expense").fill(name);
    await page.locator("#rate").fill("42.50");
    await page.locator("#description").fill("Created by e2e");
    await page.getByRole("button", { name: "Add expense" }).click();
    await expect(page.getByText("Expense added")).toBeVisible();

    await page.getByRole("link", { name: "Expense logs" }).click();
    await openEditorDrawer(page);
    await page.locator("#code").selectOption({ label: name });
    await expect(page.locator("#amount")).toHaveValue("42.50");
    await page.locator("#method").selectOption("CHEQUE");
    await page.locator("#description").fill("Created by e2e");
    await page.getByRole("button", { name: "Log expense" }).click();
    await expect(page.getByText("Log added")).toBeVisible();
    await expect(page.locator("p", { hasText: "log total" }))
      .toContainText(formatMoney(before.value + 42.5, before.currency));

    await page.goto("/reports");
    const reportTotal = parseMoney(
      await page.locator("p", { hasText: /^Total expense$/ }).locator("..").locator("p").last().textContent(),
    );
    expect(reportTotal.value).toBeCloseTo(before.value + 42.5, 2);

    // Clean up the log and its code so repeated runs stay deterministic.
    await page.goto("/expenses?tab=logs");
    const logSearch = page.locator('[data-guide="expenses-search"] input[name="q"]');
    await logSearch.fill(name);
    await logSearch.press("Enter");
    const logRow = page.locator('[data-guide="expenses-list"] tbody tr').filter({ hasText: name });
    await expect(logRow).toBeVisible();
    await logRow.locator('button[type="button"]').first().click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Log deleted")).toBeVisible();

    await page.goto("/expenses?tab=codes");
    const codeSearch = page.locator('[data-guide="expenses-search"] input[name="q"]');
    await codeSearch.fill(name);
    await codeSearch.press("Enter");
    const codeRow = page.locator('[data-guide="expenses-list"] tbody tr').filter({ hasText: name });
    await expect(codeRow).toBeVisible();
    await codeRow.locator('button[type="button"]').first().click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Expense deleted")).toBeVisible();
  });

  test("day close: counted cash variance matches system cash", async ({ page }) => {
    await page.goto("/day-close");
    const systemCash = Number((await page.locator('input[name="systemCash"]').getAttribute("value")) ?? "0");
    const countedCash = Math.round((systemCash + 25) * 100) / 100;
    await page.locator('input[name="countedCash"]').fill(String(countedCash));
    await page.locator('input[name="note"]').fill("E2E variance check");
    await page.getByRole("button", { name: /Close day|Update closing/ }).click();
    await expect(page.getByText("Day closed")).toBeVisible();
    await expect(page.getByText(/Variance: .*25\.00/)).toBeVisible();
  });

  test("custom labels: save, apply to invoice grid, and restore", async ({ page }) => {
    await page.goto("/settings?tab=labels");
    const original = await page.locator("#val_ITEM").inputValue();
    const custom = "Medicine / Item";
    try {
      await page.locator("#val_ITEM").fill(custom);
      await page.getByRole("button", { name: "Save labels" }).click();
      await expect(page.getByText("Labels saved")).toBeVisible();

      await page.goto("/invoices");
      const header = page.locator("thead th", { hasText: `${custom} *` });
      await expect(header).toBeVisible();
    } finally {
      await page.goto("/settings?tab=labels");
      await page.locator("#val_ITEM").fill(original);
      await page.getByRole("button", { name: "Save labels" }).click();
      await expect(page.getByText("Labels saved")).toBeVisible();
    }
  });

  test("global settings: save and restore expiry alert threshold", async ({ page }) => {
    await page.goto("/settings?tab=global");
    const original = await page.locator("#gs__ExpiryAlertBefore").inputValue();
    try {
      await page.locator("#gs__ExpiryAlertBefore").fill("45");
      await page.getByRole("button", { name: "Save global settings" }).click();
      await expect(page.getByText("Settings saved")).toBeVisible();
      await expect(page.locator("#gs__ExpiryAlertBefore")).toHaveValue("45");
    } finally {
      await page.goto("/settings?tab=global");
      await page.locator("#gs__ExpiryAlertBefore").fill(original);
      await page.getByRole("button", { name: "Save global settings" }).click();
      await expect(page.getByText("Settings saved")).toBeVisible();
    }
  });

  test("data transfer: CSV export and import template respond", async ({ page }) => {
    await page.goto("/data-transfer");
    await expect(page.getByRole("heading", { name: "Data transfer" })).toBeVisible();

    const csv = await page.request.get("/api/export/data?view=items");
    expect(csv.ok()).toBeTruthy();
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain("Name,Pack,Group");

    const template = await page.request.get("/api/import/template?entity=items");
    expect(template.ok()).toBeTruthy();
  });
});

test.describe("super-admin data entry", () => {
  test.describe.configure({ timeout: 120_000 });
  const superLogin = process.env.E2E_SUPER_LOGIN || "superadmin";
  const superPassword = process.env.E2E_SUPER_PASSWORD || "superadmin123";

  test.beforeEach(async ({ page }) => { await login(page, superLogin, superPassword); });

  test("users and account: create user, change password, deactivate", async ({ page }) => {
    const loginName = uniqueName("e2euser");
    await page.goto("/users");
    await page.locator("#loginName").fill(loginName);
    await page.locator("#displayName").fill("E2E User");
    await page.locator("#password").fill("initial123");
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(page.getByText("User created")).toBeVisible();
    await expect(page.locator('[data-guide="users-table"]').getByText(loginName)).toBeVisible();

    await login(page, loginName, "initial123");
    await page.goto("/account");
    await page.locator("#currentPassword").fill("initial123");
    await page.locator("#newPassword").fill("changed123");
    await page.locator("#confirmPassword").fill("changed123");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Password changed")).toBeVisible();
    await login(page, loginName, "changed123");

    await login(page, superLogin, superPassword);
    await page.goto("/users");
    const row = page.locator('[data-guide="users-table"] tbody tr').filter({ hasText: loginName });
    await expect(row).toBeVisible();
    await row.locator('form button[type="submit"]').click();
    await expect(page.getByText("User deactivated")).toBeVisible();
  });

  test("roles: create a custom role", async ({ page }) => {
    const name = uniqueName("E2E Role");
    await page.goto("/roles");
    await page.locator('[data-guide="roles-create-form"] #name').fill(name);
    await page.locator('[data-guide="roles-create-form"] #description').fill("Created by e2e");
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page.getByText("Role created")).toBeVisible();
  });

  test("admin: edit shop greeting and restore", async ({ page }) => {
    await page.goto("/admin");
    const editHref = await page.locator('[data-guide="admin-shops-table"] tbody tr').first()
      .getByRole("link", { name: "Edit" }).getAttribute("href");
    expect(editHref).toBeTruthy();

    await page.goto(editHref!);
    const original = await page.locator("#greeting").inputValue();
    const updated = `E2E greeting ${Date.now()}`;
    try {
      await page.locator("#greeting").fill(updated);
      await page.getByRole("button", { name: "Save shop" }).click();
      await expect(page.getByText("Shop updated")).toBeVisible();

      await page.goto(editHref!);
      await expect(page.locator("#greeting")).toHaveValue(updated);
    } finally {
      await page.goto(editHref!);
      await page.locator("#greeting").fill(original);
      await page.getByRole("button", { name: "Save shop" }).click();
      await expect(page.getByText("Shop updated")).toBeVisible();
    }
  });
});
