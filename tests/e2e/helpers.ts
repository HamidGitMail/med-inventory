import { expect, type Page } from "@playwright/test";

export const creds = {
  login: process.env.E2E_LOGIN || "admin",
  password: process.env.E2E_PASSWORD || "admin123",
};

export async function login(page: Page, loginName = creds.login, password = creds.password) {
  // /login redirects an existing session to /dashboard, so clear it when switching users.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator("#loginName").fill(loginName);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  // Next devtools also renders an empty role=alert; scope this to the login
  // form's own message so a dev overlay can't be mistaken for a login failure.
  const loginError = page.locator('p[role="alert"]').filter({
    hasText: /Invalid login name|Too many failed sign-ins|not assigned to any shop/i,
  });
  const outcome = await Promise.race([
    page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 }).then(() => "navigated" as const),
    loginError.waitFor({ state: "visible", timeout: 30_000 }).then(() => "error" as const),
  ]).catch(() => "timeout" as const);

  if (outcome === "error") {
    const msg = (await loginError.textContent())?.trim() || "login failed";
    throw new Error(`Login failed for ${loginName}: ${msg}`);
  }
  if (outcome === "timeout") {
    throw new Error(`Login did not complete (still at ${page.url()}). Check E2E_LOGIN/E2E_PASSWORD and DB/seed.`);
  }

  if (page.url().includes("/shop-picker")) {
    const shopButton = page.locator('form button[type="submit"], button:has-text("Open"), a:has-text("Open")').first();
    if (await shopButton.isVisible().catch(() => false)) {
      await shopButton.click();
      await page.waitForURL((url) => !url.pathname.startsWith("/shop-picker"), { timeout: 30_000 });
    }
  }
  await expect(page).not.toHaveURL(/\/login/);
}

export async function gotoAndExpectHeading(page: Page, path: string, heading: string | RegExp) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
}

// Item pickers are identified by their datalist, not by placeholder text,
// because the shop's custom ITEM label changes the placeholder.
const itemPicker =
  'input[list="invoice-items"], input[list="bill-items"], input[list="cn-item-options"], input[list="dcn-item-options"]';

export function gridLineItemsTable(page: Page) {
  // Lists share the page with the editor, so scope grid assertions to the
  // table that actually contains the item picker.
  return page
    .locator("table")
    .filter({ has: page.locator(itemPicker) })
    .first();
}

export function gridRows(page: Page) {
  // Issue/warning rows are also <tr> elements; only data rows own an item picker.
  return gridLineItemsTable(page)
    .locator("tbody tr")
    .filter({ has: page.locator(itemPicker) });
}

export async function openEditorDrawer(page: Page) {
  // Named editor button (Stock's "Reconcile", etc.)
  const editorBtn = page.getByRole("button", { name: "Open editor panel" });
  if (await editorBtn.isVisible().catch(() => false)) {
    await editorBtn.click();
    await page.waitForTimeout(300);
    return;
  }
  // Click the first action link/button in the workspace actions area
  const action = page.locator("[data-testid='workspace-actions'] a, [data-testid='workspace-actions'] button").first();
  if (await action.isVisible().catch(() => false)) {
    await action.click();
    await page.waitForTimeout(300);
  }
}

export async function expectGridLine(page: Page) {
  const table = gridLineItemsTable(page);
  await expect(table.locator("thead th").first()).toHaveText("#");
  await expect(table.locator("thead th").nth(1)).toContainText(" *");
  await expect(table.locator("p", { hasText: /^Line 1$/ })).toHaveCount(0);
}

export async function customItemLabel(page: Page) {
  const header = await gridLineItemsTable(page).locator("thead th").nth(1).textContent();
  return (header ?? "Item *").replace(/\s*\*\s*$/, "").trim() || "Item";
}

export async function expectGridColumns(
  page: Page,
  columns: (string | RegExp)[],
  table = gridLineItemsTable(page),
) {
  for (const column of columns) {
    const pattern = typeof column === "string" ? new RegExp(`^${column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) : column;
    await expect(table.locator("thead th").filter({ hasText: pattern })).toBeVisible();
  }
}

export function uniqueName(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
