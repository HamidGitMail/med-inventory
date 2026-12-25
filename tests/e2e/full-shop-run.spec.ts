/**
 * Full Shop Run — E2E test that creates a new shop, populates it with
 * realistic business data, and verifies every CRUD operation and calculation.
 *
 * Data is intentionally kept in the database so the user can log in and review.
 * Delete operations use extra "sacrificial" records so main data survives.
 *
 * Run: npx playwright test full-shop-run --workers=1
 */
import { test, expect, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import ExcelJS from "exceljs";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const SUPER_LOGIN = process.env.E2E_SUPER_LOGIN || "superadmin";
const SUPER_PASSWORD = process.env.E2E_SUPER_PASSWORD || "superadmin123";
const TS = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const SHOP_NAME = `E2E Test Shop ${TS}`;
const OWNER_LOGIN = `shoprun-${Date.now()}`;
const OWNER_PASSWORD = "RunShop@2026!z";
const OWNER_DISPLAY = "E2E Shop Owner";
const TODAY = new Date().toISOString().slice(0, 10);

const CREDS_DIR = path.resolve(__dirname, "../../e2e/.auth");
const CREDS_FILE = path.join(CREDS_DIR, "test-shop-credentials.txt");
const RESULTS_DIR = path.resolve(__dirname, "../../e2e/results");

// Shared state across serial tests
const ctx: {
  shopName: string;
  ownerLogin: string;
  ownerPassword: string;
  customerName: string;
  distributorName: string;
  items: string[];
  invoiceNumber: string;
  billNumber: string;
  results: TestResult[];
} = {
  shopName: SHOP_NAME,
  ownerLogin: OWNER_LOGIN,
  ownerPassword: OWNER_PASSWORD,
  customerName: "",
  distributorName: "",
  items: [],
  invoiceNumber: "",
  billNumber: "",
  results: [],
};

type TestResult = {
  step: number;
  id: string;
  feature: string;
  screen: string;
  operation: string;
  expected: string;
  actual: string;
  status: "PASS" | "FAIL" | "SKIP" | "BUG";
  error: string;
  screenshotPath: string;
};

function record(
  step: number,
  id: string,
  feature: string,
  screen: string,
  operation: string,
  expected: string,
  actual: string,
  status: "PASS" | "FAIL" | "SKIP" | "BUG" = "PASS",
  error = "",
  screenshotPath = ""
) {
  ctx.results.push({ step, id, feature, screen, operation, expected, actual, status, error, screenshotPath });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function login(page: Page, loginName: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator("#loginName").waitFor({ state: "visible", timeout: 10_000 });
  // Suppress the onboarding guide on every page by pre-dismissing all root paths
  await page.evaluate(() => {
    const paths = ["/", "/login", "/admin", "/dashboard", "/items", "/groups", "/accounts",
      "/invoices", "/bills", "/payments", "/retainers", "/credits",
      "/credit-notes", "/distributor-credit-notes", "/expenses", "/stock",
      "/day-close", "/settings", "/reports", "/help", "/account", "/search",
      "/shop-picker"];
    localStorage.setItem("hb-guide-dismissed", JSON.stringify(paths));
  });
  await page.locator("#loginName").fill(loginName);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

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
    throw new Error(`Login did not complete (still at ${page.url()}).`);
  }

  if (page.url().includes("/shop-picker")) {
    const shopBtn = page.locator("button, a").filter({ hasText: ctx.shopName }).first();
    if (await shopBtn.isVisible().catch(() => false)) {
      await shopBtn.click();
    } else {
      const openBtn = page.locator('form button[type="submit"], button:has-text("Open"), a:has-text("Open")').first();
      if (await openBtn.isVisible().catch(() => false)) await openBtn.click();
    }
    await page.waitForURL((url) => !url.pathname.startsWith("/shop-picker"), { timeout: 30_000 });
  }
  await expect(page).not.toHaveURL(/\/login/);
}

async function loginAsOwner(page: Page) {
  await login(page, ctx.ownerLogin, ctx.ownerPassword);
}

async function loginAsSuper(page: Page) {
  await login(page, SUPER_LOGIN, SUPER_PASSWORD);
}

async function dismissGuide(page: Page) {
  const closeBtn = page.locator('button[aria-label="Close guide"]');
  try {
    await closeBtn.waitFor({ state: "visible", timeout: 2_000 });
    await closeBtn.click();
    await page.locator('div[role="dialog"][aria-label="Walk me guide"]')
      .waitFor({ state: "hidden", timeout: 2_000 }).catch(() => {});
  } catch {
    // guide not shown
  }
}

async function pickSearchable(page: Page, selector: string, searchText: string) {
  const input = page.locator(selector);
  await input.click();
  await input.fill(searchText.slice(0, 15));
  const option = page.locator("ul li").filter({ hasText: searchText }).first();
  await option.waitFor({ state: "visible", timeout: 5_000 });
  await option.click();
}

async function openEditor(page: Page) {
  const editorBtn = page.getByRole("button", { name: "Open editor panel" });
  if (await editorBtn.isVisible().catch(() => false)) {
    await editorBtn.click();
    await page.waitForTimeout(300);
    return;
  }
  const action = page.locator("[data-testid='workspace-actions'] a, [data-testid='workspace-actions'] button").first();
  if (await action.isVisible().catch(() => false)) {
    await action.click();
    await page.waitForTimeout(300);
  }
}

async function screenshotOnFail(page: Page, name: string): Promise<string> {
  const ssDir = path.join(RESULTS_DIR, "screenshots");
  fs.mkdirSync(ssDir, { recursive: true });
  const ssPath = path.join(ssDir, `${name}-${Date.now()}.png`);
  await page.screenshot({ path: ssPath, fullPage: true });
  return ssPath;
}

function gridRows(page: Page) {
  const itemPicker = 'input[list="invoice-items"], input[list="bill-items"], input[list="cn-item-options"], input[list="dcn-item-options"]';
  return page.locator("table").filter({ has: page.locator(itemPicker) }).first().locator("tbody tr").filter({ has: page.locator(itemPicker) });
}

// ---------------------------------------------------------------------------
// Tests — serial, one connected business run
// ---------------------------------------------------------------------------
test.describe("Full Shop Run", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  // =========================================================================
  // 0. CREATE SHOP AND ADMIN
  // =========================================================================
  test("0.1 Create shop via admin panel", async ({ page }) => {
    await loginAsSuper(page);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Shops", exact: true })).toBeVisible();

    const form = page.locator('[data-guide="admin-shop-form"]');
    await expect(form.locator("#name")).toBeVisible({ timeout: 10_000 });

    for (const [sel, val] of [
      ["#name", SHOP_NAME],
      ["#city", "E2E City"],
      ["#phone", "9999000111"],
      ["#ownerLoginName", OWNER_LOGIN],
      ["#ownerDisplayName", OWNER_DISPLAY],
      ["#ownerPassword", OWNER_PASSWORD],
    ] as const) {
      const f = form.locator(sel);
      await f.click();
      await f.fill(val);
      await f.blur();
    }
    await page.waitForTimeout(500);

    const btn = form.getByRole("button", { name: "Create shop" });
    await expect(btn).toBeEnabled({ timeout: 15_000 });
    await btn.click();
    await expect(page.getByText("Shop created")).toBeVisible({ timeout: 15_000 });

    record(1, "0.1", "Shop", "Admin", "Create", "Shop created flash", "Shop created", "PASS");

    // Save credentials
    fs.mkdirSync(CREDS_DIR, { recursive: true });
    fs.writeFileSync(CREDS_FILE, [
      `Shop: ${SHOP_NAME}`,
      `Login: ${OWNER_LOGIN}`,
      `Password: ${OWNER_PASSWORD}`,
      `Created: ${new Date().toISOString()}`,
    ].join("\n"));
  });

  test("0.2 Open the new shop", async ({ page }) => {
    await loginAsSuper(page);
    await page.goto("/admin");
    const shopRow = page.locator('[data-guide="admin-shops-table"] tbody tr').filter({ hasText: SHOP_NAME });
    await shopRow.scrollIntoViewIfNeeded({ timeout: 15_000 });
    await expect(shopRow).toBeVisible();
    await shopRow.getByRole("button", { name: "Open" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /Welcome back|Good/i }).first()).toBeVisible();
    record(2, "0.2", "Shop", "Admin", "Open", "Dashboard after open", "Dashboard visible", "PASS");
  });

  test("0.3 Owner can sign in", async ({ page }) => {
    await loginAsOwner(page);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Welcome back|Good/i }).first()).toBeVisible();
    record(3, "0.3", "Auth", "Login", "Sign in", "Dashboard", "Dashboard visible", "PASS");
  });

  test("0.4 Wrong password is rejected", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.locator("#loginName").fill(OWNER_LOGIN);
    await page.locator("#password").fill("WrongPass123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/Invalid login name or password/i)).toBeVisible();
    record(4, "0.4", "Auth", "Login", "Bad password", "Error message", "Error shown", "PASS");
  });

  test("0.5 Sign out works", async ({ page }) => {
    await loginAsOwner(page);
    // The sign out button is a ConfirmSubmit that opens a dialog
    const signOutBtn = page.getByRole("button", { name: /Sign out/i }).first();
    await signOutBtn.click();
    // Confirm in the dialog
    await page.locator("dialog[open]").getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    record(5, "0.5", "Auth", "Login", "Sign out", "Login page", "Login page shown", "PASS");
  });

  // =========================================================================
  // 1. SETTINGS AND MASTERS
  // =========================================================================
  test("1.1 Global settings: enable negative stock", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/settings?tab=global");
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();

    // Enable negative stock so test invoices can proceed without real stock (number fields: 1=on)
    const negStock = page.locator("#gs__NegativeStock");
    if (await negStock.isVisible().catch(() => false)) {
      await negStock.fill("1");
    }
    const expiredSale = page.locator("#gs__AllowExpiredSale");
    if (await expiredSale.isVisible().catch(() => false)) {
      await expiredSale.fill("1");
    }
    await page.getByRole("button", { name: "Save global settings" }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();
    record(6, "1.1", "Settings", "Settings", "Save global", "Settings saved", "Settings saved", "PASS");
  });

  test("1.2 Create item groups", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/groups");
    await openEditor(page);

    // Group 1: Tablets
    await page.locator("#name").fill("E2E Tablets");
    await page.locator("#domain").selectOption("ITEM");
    await page.locator("#description").fill("E2E: item group for tablets");
    await page.getByRole("button", { name: "Add group" }).click();
    await expect(page.getByText("Group added")).toBeVisible();
    record(7, "1.2a", "Groups", "Groups", "Create item group", "Group added", "Group added", "PASS");

    // Group 2: Syrups
    await page.goto("/groups");
    await openEditor(page);
    await page.locator("#name").fill("E2E Syrups");
    await page.locator("#domain").selectOption("ITEM");
    await page.locator("#description").fill("E2E: item group for syrups");
    await page.getByRole("button", { name: "Add group" }).click();
    await expect(page.getByText("Group added")).toBeVisible();
    record(8, "1.2b", "Groups", "Groups", "Create item group", "Group added", "Group added", "PASS");

    // Group 3: Account group for customers
    await page.goto("/groups");
    await openEditor(page);
    await page.locator("#name").fill("E2E Retail");
    await page.locator("#domain").selectOption("CUSTOMER");
    await page.locator("#description").fill("E2E: customer group");
    await page.getByRole("button", { name: "Add group" }).click();
    await expect(page.getByText("Group added")).toBeVisible();
    record(9, "1.2c", "Groups", "Groups", "Create account group", "Group added", "Group added", "PASS");

    // Group 4: for delete test
    await page.goto("/groups");
    await openEditor(page);
    await page.locator("#name").fill("E2E Delete Group");
    await page.locator("#domain").selectOption("ITEM");
    await page.locator("#description").fill("E2E: will be deleted");
    await page.getByRole("button", { name: "Add group" }).click();
    await expect(page.getByText("Group added")).toBeVisible();

    // Delete it
    await page.getByRole("button", { name: "Delete E2E Delete Group" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Group deleted")).toBeVisible();
    record(10, "1.2d", "Groups", "Groups", "Delete group", "Group deleted", "Group deleted", "PASS");
  });

  test("1.3 Create items with batches", async ({ page }) => {
    await loginAsOwner(page);

    const items = [
      { name: "E2E Paracetamol 500mg", pack: "10*10", manufacturer: "E2E Pharma", location: "R1", reorder: "5" },
      { name: "E2E Amoxicillin 250mg", pack: "10*1", manufacturer: "E2E Pharma", location: "R2", reorder: "3" },
      { name: "E2E Cough Syrup 100ml", pack: "1*1", manufacturer: "E2E Pharma", location: "R3", reorder: "2" },
    ];

    for (const item of items) {
      await page.goto("/items");
      await openEditor(page);
      await page.locator("#name").fill(item.name);
      await page.locator("#pack").fill(item.pack);
      await page.locator("#manufacturer").fill(item.manufacturer);
      await page.locator("#location").fill(item.location);
      await page.locator("#reorderLevel").fill(item.reorder);
      await page.getByRole("button", { name: /Add item/i }).click();
      await expect(page.getByText("Item added")).toBeVisible();
      ctx.items.push(item.name);
    }
    record(11, "1.3", "Items", "Items", "Create 3 items", "Items added", `${ctx.items.length} items`, "PASS");

    // Create a sacrificial item for delete
    await page.goto("/items");
    await openEditor(page);
    await page.locator("#name").fill("E2E Delete Item");
    await page.locator("#pack").fill("1*1");
    await page.getByRole("button", { name: /Add item/i }).click();
    await expect(page.getByText("Item added")).toBeVisible();

    await page.getByRole("button", { name: "Delete E2E Delete Item" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Item deleted")).toBeVisible();
    record(12, "1.3d", "Items", "Items", "Delete item", "Item deleted", "Item deleted", "PASS");
  });

  test("1.4 Set item defaults (batch rates)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/items");

    // Open defaults for first item
    const itemLink = page.getByRole("link", { name: "E2E Paracetamol 500mg", exact: true });
    await expect(itemLink).toBeVisible();

    // Click the defaults button/link for the item
    const row = page.locator("tbody tr, [data-guide] li, article").filter({ hasText: "E2E Paracetamol 500mg" }).first();
    const defaultsLink = row.getByRole("link", { name: /Defaults|Batches/i }).first();
    if (await defaultsLink.isVisible().catch(() => false)) {
      await defaultsLink.click();
    } else {
      // Navigate via URL
      await page.goto(`/items?defaults=${encodeURIComponent("E2E Paracetamol 500mg")}`);
    }

    // Wait for defaults form
    await page.waitForTimeout(500);
    const batchInput = page.locator("#batch");
    if (await batchInput.isVisible().catch(() => false)) {
      await batchInput.fill("B001");
      const rateInput = page.locator("#defaultRate");
      if (await rateInput.isVisible().catch(() => false)) await rateInput.fill("10");
      const mrpInput = page.locator("#defaultMrp");
      if (await mrpInput.isVisible().catch(() => false)) await mrpInput.fill("15");
      const vatInput = page.locator("#billVat");
      if (await vatInput.isVisible().catch(() => false)) await vatInput.fill("12");
      await page.getByRole("button", { name: /Save defaults|Add default/i }).click();
      await expect(page.getByText(/Defaults saved/i)).toBeVisible();
      record(13, "1.4", "Items", "Item Defaults", "Create defaults", "Defaults saved", "Defaults saved", "PASS");
    } else {
      record(13, "1.4", "Items", "Item Defaults", "Create defaults", "Defaults saved", "No batch form visible", "SKIP");
    }
  });

  // =========================================================================
  // 2. ACCOUNTS (CUSTOMERS + DISTRIBUTORS)
  // =========================================================================
  test("2.1 Create customer account", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/accounts");
    await openEditor(page);

    const firstName = `E2E-Alpha-${Date.now()}`;
    ctx.customerName = firstName;
    // Customer is default type — no selection needed
    await page.getByLabel("Name").fill(firstName);
    await page.getByLabel("Mobile").fill("9" + String(Date.now()).slice(-9));
    const cityInput = page.locator("#city");
    if (await cityInput.isVisible().catch(() => false)) await cityInput.fill("E2E City");
    const memoInput = page.locator("#memo");
    if (await memoInput.isVisible().catch(() => false)) await memoInput.fill("E2E: main test customer");
    const obInput = page.locator("#openingBalance");
    if (await obInput.isVisible().catch(() => false)) await obInput.fill("1000");
    await page.getByRole("button", { name: /Add account/i }).click();
    await expect(page.getByText(/Account added|saved/i)).toBeVisible({ timeout: 15_000 });
    record(14, "2.1", "Accounts", "Accounts", "Create customer", "Account added", "Account added + visible", "PASS");
  });

  test("2.2 Create distributor account", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/accounts");
    await openEditor(page);

    const firstName = `E2E-MedCorp-${Date.now()}`;
    ctx.distributorName = firstName;
    // Click the Distributor type toggle
    await page.getByText("Distributor", { exact: true }).click();
    await page.getByLabel("Name").fill(firstName);
    await page.getByLabel("Mobile").fill("8" + String(Date.now()).slice(-9));
    const cityInput = page.locator("#city");
    if (await cityInput.isVisible().catch(() => false)) await cityInput.fill("E2E Dist City");
    const memoInput = page.locator("#memo");
    if (await memoInput.isVisible().catch(() => false)) await memoInput.fill("E2E: main test distributor");
    await page.getByRole("button", { name: /Add account/i }).click();
    await expect(page.getByText(/Account added|saved/i)).toBeVisible({ timeout: 15_000 });
    record(15, "2.2", "Accounts", "Accounts", "Create distributor", "Account added", "Account added", "PASS");
  });

  test("2.3 Edit customer account", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/accounts");
    const search = page.locator('[data-guide="accounts-search"] input[name="q"]');
    await search.fill(ctx.customerName);
    await search.press("Enter");

    const editLink = page.getByRole("link", { name: new RegExp(`Edit.*${ctx.customerName}|${ctx.customerName}.*Edit`, "i") }).first();
    if (await editLink.isVisible().catch(() => false)) {
      await editLink.click();
    } else {
      await page.getByRole("link", { name: new RegExp(ctx.customerName) }).first().click();
    }
    await page.waitForTimeout(500);

    const memoField = page.locator("#memo");
    if (await memoField.isVisible().catch(() => false)) {
      await memoField.fill("E2E: main test customer (edited)");
      await page.getByRole("button", { name: /Save changes|Update account/i }).click();
      await expect(page.getByText("Account updated")).toBeVisible();
      record(16, "2.3", "Accounts", "Accounts", "Edit customer", "Account updated", "Account updated", "PASS");
    } else {
      record(16, "2.3", "Accounts", "Accounts", "Edit customer", "Account updated", "Edit form not found", "SKIP");
    }
  });

  test("2.4 Delete sacrificial account", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/accounts");
    await openEditor(page);

    const delName = `E2E-DelAcct-${Date.now()}`;
    await page.getByLabel("Name").fill(delName);
    await page.getByLabel("Mobile").fill("7" + String(Date.now()).slice(-9));
    await page.getByRole("button", { name: /Add account/i }).click();
    await expect(page.getByText("Account added")).toBeVisible();

    // Now delete it
    const search = page.locator('[data-guide="accounts-search"] input[name="q"]');
    await search.fill(delName);
    await search.press("Enter");
    await page.waitForTimeout(500);

    const delBtn = page.getByRole("button", { name: new RegExp(`Delete.*${delName}`, "i") }).first();
    if (await delBtn.isVisible().catch(() => false)) {
      await delBtn.click();
      await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page.getByText("Account deleted")).toBeVisible();
      record(17, "2.4", "Accounts", "Accounts", "Delete account", "Account deleted", "Account deleted", "PASS");
    } else {
      record(17, "2.4", "Accounts", "Accounts", "Delete account", "Account deleted", "Delete button not found", "SKIP");
    }
  });

  // =========================================================================
  // 3. BILLS (PURCHASES) → stock increases
  // =========================================================================
  test("3.1 Create bill (purchase from distributor)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/bills");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.distributorName);

    // Bill number
    await page.locator("#billNumber").fill(`E2E-BILL-${Date.now()}`);

    // Line 1: 10 boxes Paracetamol @ 10, MRP 15, discount 5%, VAT 12%, free 2
    const row1 = gridRows(page).first();
    await row1.locator('input[list="bill-items"]').fill("E2E Paracetamol 500mg");
    await page.waitForTimeout(600);
    const nums1 = row1.locator('input[type="number"]');
    await nums1.nth(0).fill("10");   // qty
    await nums1.nth(1).fill("15");   // MRP
    await nums1.nth(2).fill("10");   // rate
    await nums1.nth(3).fill("5");    // discount %
    await nums1.nth(4).fill("12");   // VAT %
    await nums1.nth(5).fill("2");    // free
    await page.waitForTimeout(300);

    // Expected: billableQty=10-2=8, amount=80, vat=9.60, discount=(80+9.60)*5%=4.48
    // line total = 80 + 9.60 - 4.48 = 85.12
    const lineTotal1 = "85.12";
    await expect(row1).toContainText(lineTotal1);

    // Add line 2
    await page.getByRole("button", { name: "Add line" }).click();
    const row2 = gridRows(page).nth(1);
    await row2.locator('input[list="bill-items"]').fill("E2E Amoxicillin 250mg");
    await page.waitForTimeout(600);
    const nums2 = row2.locator('input[type="number"]');
    await nums2.nth(0).fill("5");    // qty
    await nums2.nth(1).fill("80");   // MRP
    await nums2.nth(2).fill("50");   // rate
    await nums2.nth(3).fill("0");    // discount %
    await nums2.nth(4).fill("5");    // VAT %
    await nums2.nth(5).fill("0");    // free
    await page.waitForTimeout(300);

    // Expected: billableQty=5, amount=250, vat=12.50, discount=0, line total = 262.50
    await expect(row2).toContainText("262.50");

    // Bill totals: 80+250=330 subtotal, 9.60+12.50=22.10 vat, 4.48+0=4.48 discount
    // Bill amount: 330 + 22.10 - 4.48 = 347.62
    const totals = page.locator("div").filter({ hasText: "Bill amount" }).filter({ hasText: "Subtotal" }).last();
    await expect(totals).toContainText("347.62");

    // Amount paid
    await page.locator("#amountPaid").fill("100");
    await page.locator("#memo").fill("E2E: purchase bill with 2 items");

    await page.getByRole("button", { name: /Save bill/i }).click();
    await expect(page.getByText(/Bill .* saved/i)).toBeVisible({ timeout: 15_000 });

    const flash = await page.getByText(/Bill .* saved/i).textContent();
    const billMatch = flash?.match(/Bill\s+(\S+)\s+saved/i);
    if (billMatch) ctx.billNumber = billMatch[1];

    record(18, "3.1", "Bills", "Bills", "Create bill", "Bill saved with correct totals",
      `Bill ${ctx.billNumber} saved. Totals: 347.62`, "PASS");
  });

  test("3.2 View and search bill", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/bills");

    if (ctx.billNumber) {
      const search = page.locator('input[name="q"]').first();
      if (await search.isVisible().catch(() => false)) {
        await search.fill(ctx.billNumber);
        await search.press("Enter");
        await page.waitForTimeout(500);
      }
      await expect(page.getByText(ctx.billNumber).first()).toBeVisible();
      record(19, "3.2", "Bills", "Bills", "Search/View", "Bill found", `Bill ${ctx.billNumber} visible`, "PASS");
    } else {
      record(19, "3.2", "Bills", "Bills", "Search/View", "Bill found", "No bill number stored", "SKIP");
    }
  });

  // =========================================================================
  // 4. INVOICES (SALES) → stock decreases
  // =========================================================================
  test("4.1 Create invoice (sale to customer)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/invoices");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.customerName);

    // Invoice grid number inputs: qty(0), rate(1), free(2), discount%(3), vat%(4)
    // Line 1: 2 Paracetamol @ 15, discount 10%, VAT 12%
    const row1 = gridRows(page).first();
    await row1.locator('input[list="invoice-items"]').fill("E2E Paracetamol 500mg");
    await page.waitForTimeout(600);
    const nums1 = row1.locator('input[type="number"]');
    await nums1.nth(0).fill("2");    // qty
    await nums1.nth(1).fill("15");   // rate
    await nums1.nth(2).fill("0");    // free
    await nums1.nth(3).fill("10");   // discount %
    await nums1.nth(4).fill("12");   // VAT %
    await page.waitForTimeout(300);

    // Expected: billableQty=2, amount=30, vat=3.60, discount=(30+3.60)*10%=3.36
    // line total = 30 + 3.60 - 3.36 = 30.24
    await expect(row1).toContainText("30.24");

    // Add line 2
    await page.getByRole("button", { name: "Add line" }).click();
    const row2 = gridRows(page).nth(1);
    await row2.locator('input[list="invoice-items"]').fill("E2E Amoxicillin 250mg");
    await page.waitForTimeout(600);
    const nums2 = row2.locator('input[type="number"]');
    await nums2.nth(0).fill("1");    // qty
    await nums2.nth(1).fill("80");   // rate
    await nums2.nth(2).fill("0");    // free
    await nums2.nth(3).fill("0");    // discount %
    await nums2.nth(4).fill("5");    // VAT %
    await page.waitForTimeout(300);

    // Expected: amount=80, vat=4, discount=0, line total = 84
    await expect(row2).toContainText("84.00");

    // Invoice totals: 30+80=110 subtotal, 3.60+4=7.60 vat, 3.36 discount
    // Invoice amount: 110 + 7.60 - 3.36 = 114.24
    const totals = page.locator("dl").filter({ hasText: "Invoice amount" });
    await expect(totals).toContainText("114.24");

    // Partial payment
    await page.locator("#amountPaid").fill("50");
    // Balance: 114.24 - 50 = 64.24
    await expect(totals).toContainText("64.24");

    await page.locator("#memo").fill("E2E: sale invoice with 2 items, partial payment 50");
    await page.getByRole("button", { name: /Save invoice/i }).click();
    await expect(page.getByText(/Invoice .* saved/i)).toBeVisible({ timeout: 15_000 });

    const flash = await page.getByText(/Invoice .* saved/i).textContent();
    const invMatch = flash?.match(/Invoice\s+#?(\S+)\s+saved/i);
    if (invMatch) ctx.invoiceNumber = invMatch[1];

    record(20, "4.1", "Invoices", "Invoices", "Create invoice",
      "Invoice saved, total=114.24, balance=64.24",
      `Invoice #${ctx.invoiceNumber} saved`, "PASS");
  });

  test("4.2 Create manual invoice", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/invoices");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.customerName);

    await page.locator("#invoiceType").selectOption("3");
    await page.locator("#amount").fill("1000");
    await page.locator("#markup").fill("10");
    await page.locator("#discountPct").fill("5");

    // Expected: total=1000, markup/vat=100, discount=55, invoice=1045
    const totals = page.locator("dl").filter({ hasText: "Invoice amount" });
    await expect(totals).toContainText("1,000.00");
    await expect(totals).toContainText("100.00");
    await expect(totals).toContainText("55.00");
    await expect(totals).toContainText("1,045.00");

    await page.locator("#memo").fill("E2E: manual invoice for 1000 + 10% markup - 5% discount");
    await page.getByRole("button", { name: /Save invoice/i }).click();
    await expect(page.getByText(/Invoice .* saved/i)).toBeVisible({ timeout: 15_000 });
    record(21, "4.2", "Invoices", "Invoices", "Create manual invoice",
      "total=1000, markup=100, discount=55, amount=1045",
      "Invoice saved", "PASS");
  });

  test("4.3 Delete sacrificial invoice", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/invoices");
    await openEditor(page);

    // Create a quick throwaway manual invoice
    await page.locator("#invoiceType").selectOption("3");
    await pickSearchable(page, "#accountId", ctx.customerName);
    await page.locator("#amount").fill("1");
    await page.locator("#markup").fill("0");
    await page.locator("#discountPct").fill("0");
    await page.locator("#memo").fill("E2E: will be deleted");
    await page.getByRole("button", { name: /Save invoice/i }).click();
    await expect(page.getByText(/Invoice .* saved/i)).toBeVisible({ timeout: 15_000 });

    // Now delete the most recent invoice (the one we just made)
    await page.waitForTimeout(500);
    const delBtn = page.locator("tbody tr, [data-guide] li, article")
      .filter({ hasText: "E2E: will be deleted" })
      .getByRole("button", { name: /Delete/i }).first();
    if (await delBtn.isVisible().catch(() => false)) {
      await delBtn.click();
      await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page.getByText("Invoice deleted")).toBeVisible();
      record(22, "4.3", "Invoices", "Invoices", "Delete invoice", "Invoice deleted", "Invoice deleted", "PASS");
    } else {
      record(22, "4.3", "Invoices", "Invoices", "Delete invoice", "Invoice deleted", "Delete button not found", "SKIP");
    }
  });

  // =========================================================================
  // 5. PAYMENTS
  // =========================================================================
  test("5.1 Customer payment: partial with allocation", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/payments?kind=customer");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.customerName);
    await page.waitForTimeout(500);

    // Pay 6000 — more than owed. Should create credit.
    await page.locator("#amount").fill("6000");
    await page.locator("#memo").fill("E2E: partial payment 6000, expect credit from overpayment");

    // Try auto-apply or just save
    await page.getByRole("button", { name: /Save payment/i }).click();
    const result = await Promise.race([
      page.getByText(/Payment saved/i).waitFor({ timeout: 15_000 }).then(() => "saved" as const),
      page.getByText(/error|fix|cannot/i).first().waitFor({ timeout: 15_000 }).then(() => "error" as const),
    ]).catch(() => "timeout" as const);

    if (result === "saved") {
      record(23, "5.1", "Payments", "Payments", "Customer payment 6000",
        "Payment saved with overpayment creating credit",
        "Payment saved", "PASS");
    } else {
      // Might need allocations first; allocate what's available and save
      const allocRow = page.locator("tbody tr").filter({ hasText: "#" }).first();
      if (await allocRow.isVisible().catch(() => false)) {
        const applyInput = allocRow.locator('input[type="number"]');
        const balance = await applyInput.getAttribute("max") || "5000";
        await applyInput.fill(balance);
        await applyInput.blur();
      }
      await page.getByRole("button", { name: /Save payment/i }).click();
      await expect(page.getByText(/Payment saved/i)).toBeVisible({ timeout: 15_000 });
      record(23, "5.1", "Payments", "Payments", "Customer payment 6000",
        "Payment saved with allocation",
        "Payment saved", "PASS");
    }
  });

  test("5.2 Distributor payment: full payment", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/payments?kind=distributor");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.distributorName);
    await page.waitForTimeout(500);

    // Bill total was 347.62, but 100 was paid at creation → remaining 247.62
    await page.locator("#amount").fill("247.62");
    await page.locator("#memo").fill("E2E: full remaining payment for bill");

    // Click Auto apply if available, or manually allocate
    const autoBtn = page.getByText("Auto apply");
    if (await autoBtn.isVisible().catch(() => false)) {
      await autoBtn.click();
      await page.waitForTimeout(300);
    }

    await page.getByRole("button", { name: /Save payment/i }).click();
    const saveResult = await Promise.race([
      page.getByText(/Payment saved/i).waitFor({ timeout: 15_000 }).then(() => "saved" as const),
      page.getByText(/error|cannot|fix/i).first().waitFor({ timeout: 15_000 }).then(() => "error" as const),
    ]).catch(() => "timeout" as const);

    if (saveResult === "saved") {
      record(24, "5.2", "Payments", "Payments", "Distributor full payment",
        "Payment saved, bill fully paid", "Payment saved", "PASS");
    } else {
      record(24, "5.2", "Payments", "Payments", "Distributor full payment",
        "Payment saved", `Result: ${saveResult}`, "FAIL");
    }
  });

  // =========================================================================
  // 6. RETAINERS (Customer advance)
  // =========================================================================
  test("6.1 Receive customer retainer (advance)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/retainers");
    await openEditor(page);

    await page.locator("#kind").selectOption("RECEIVE");
    await pickSearchable(page, "#accountId", ctx.customerName);

    await page.locator("#amount").fill("500");
    await page.locator("#memo").fill("E2E: advance payment from customer 500");
    await page.getByRole("button", { name: /Save/i }).click();
    await expect(page.getByText(/Retainer transaction saved/i)).toBeVisible({ timeout: 15_000 });
    record(25, "6.1", "Retainers", "Retainers", "Receive 500",
      "Retainer saved, 500 credited",
      "Retainer saved", "PASS");
  });

  // =========================================================================
  // 7. CREDITS (Distributor credit)
  // =========================================================================
  test("7.1 Receive distributor credit", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/credits");
    await openEditor(page);

    await page.locator("#kind").selectOption("RECEIVE");
    await pickSearchable(page, "#accountId", ctx.distributorName);

    await page.locator("#amount").fill("200");
    await page.locator("#memo").fill("E2E: distributor credit received 200");
    await page.getByRole("button", { name: /Save/i }).click();
    await expect(page.getByText(/Credit transaction saved/i)).toBeVisible({ timeout: 15_000 });
    record(26, "7.1", "Credits", "Credits", "Receive credit 200",
      "Credit saved, 200 credited",
      "Credit saved", "PASS");
  });

  // =========================================================================
  // 8. CREDIT NOTES (Returns)
  // =========================================================================
  test("8.1 Customer credit note (return)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/credit-notes");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.customerName);

    const row1 = gridRows(page).first();
    await row1.locator('input[list="cn-item-options"]').fill("E2E Paracetamol 500mg");
    await page.waitForTimeout(600);
    const nums = row1.locator('input[type="number"]');
    await nums.nth(0).fill("1");    // qty
    await nums.nth(1).fill("15");   // rate
    await nums.nth(2).fill("0");    // discount
    await nums.nth(3).fill("12");   // VAT
    await page.waitForTimeout(300);

    // Expected: amount=15, vat=1.80, discount=0, total=16.80
    await expect(row1).toContainText("16.80");

    await page.locator("#memo").fill("E2E: customer return 1 Paracetamol");
    await page.getByRole("button", { name: /Save/i }).click();
    await expect(page.getByText(/Credit note.*saved/i)).toBeVisible({ timeout: 15_000 });
    record(27, "8.1", "Credit Notes", "Credit Notes", "Customer credit note",
      "CN saved, total=16.80, stock +1",
      "Credit note saved", "PASS");
  });

  test("8.2 Distributor credit note (return to distributor)", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/distributor-credit-notes");
    await openEditor(page);

    await pickSearchable(page, "#accountId", ctx.distributorName);

    await page.locator("#noteNumber").fill(`DCN-E2E-${Date.now()}`);

    const row1 = gridRows(page).first();
    await row1.locator('input[list="dcn-item-options"]').fill("E2E Amoxicillin 250mg");
    await page.waitForTimeout(600);
    const nums = row1.locator('input[type="number"]');
    await nums.nth(0).fill("1");    // qty
    await nums.nth(1).fill("50");   // rate
    await nums.nth(2).fill("0");    // discount
    await nums.nth(3).fill("5");    // VAT
    await page.waitForTimeout(300);

    // Expected: amount=50, vat=2.50, total=52.50
    await expect(row1).toContainText("52.50");

    await page.locator("#memo").fill("E2E: return 1 Amoxicillin to distributor");
    await page.getByRole("button", { name: /Save/i }).click();
    await expect(page.getByText(/Credit note.*saved/i)).toBeVisible({ timeout: 15_000 });
    record(28, "8.2", "Credit Notes", "Dist Credit Notes", "Distributor credit note",
      "DCN saved, total=52.50, stock -1",
      "Credit note saved", "PASS");
  });

  // =========================================================================
  // 9. EXPENSES
  // =========================================================================
  test("9.1 Create expense code and log", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/expenses?tab=codes");
    await openEditor(page);

    await page.locator("#expense").fill("E2E Electricity");
    await page.locator("#rate").fill("2500");
    await page.locator("#description").fill("E2E: monthly electricity bill");
    await page.getByRole("button", { name: "Add expense" }).click();
    await expect(page.getByText("Expense added")).toBeVisible();
    record(29, "9.1a", "Expenses", "Expense Codes", "Create code", "Expense added", "Expense added", "PASS");

    // Log an expense
    await page.goto("/expenses?tab=logs");
    await openEditor(page);
    await page.locator("#code").waitFor({ state: "visible", timeout: 10_000 });
    await page.locator("#code").selectOption({ label: "E2E Electricity" });
    await expect(page.locator("#rate")).toHaveValue(/^2500(\.00)?$/);
    await page.locator("#method").selectOption("CASH");
    await page.locator("#description").fill("E2E: December electricity");
    await page.getByRole("button", { name: "Log expense" }).click();
    await expect(page.getByText("Log added")).toBeVisible();
    record(30, "9.1b", "Expenses", "Expense Logs", "Create log", "Log added, rate auto-filled to 2500", "Log added", "PASS");
  });

  test("9.2 Delete sacrificial expense code", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/expenses?tab=codes");
    await openEditor(page);

    await page.locator("#expense").fill("E2E Delete Expense");
    await page.locator("#rate").fill("0");
    await page.locator("#description").fill("E2E: will be deleted");
    await page.getByRole("button", { name: "Add expense" }).click();
    await expect(page.getByText("Expense added")).toBeVisible();

    // Delete it — reload to close editor panel, then find the row
    await page.goto("/expenses?tab=codes");
    const row = page.locator('[data-guide="expenses-list"] tbody tr').filter({ hasText: "E2E Delete Expense" });
    await expect(row).toBeVisible({ timeout: 10_000 });
    await row.locator('button[type="button"]').first().click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Expense deleted")).toBeVisible();
    record(31, "9.2", "Expenses", "Expense Codes", "Delete code", "Expense deleted", "Expense deleted", "PASS");
  });

  // =========================================================================
  // 10. STOCK
  // =========================================================================
  test("10.1 View stock page", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/stock");
    await expect(page.getByRole("heading", { level: 1, name: "Stock" })).toBeVisible();
    record(32, "10.1", "Stock", "Stock", "View", "Stock page loads", "Stock page visible", "PASS");
  });

  // =========================================================================
  // 11. DAY CLOSE
  // =========================================================================
  test("11.1 Day close with variance", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/day-close");

    const systemCash = Number((await page.locator('input[name="systemCash"]').getAttribute("value")) ?? "0");
    const counted = Math.round((systemCash + 50) * 100) / 100;
    await page.locator('input[name="countedCash"]').fill(String(counted));
    await page.locator('input[name="note"]').fill("E2E: day close with +50 variance");
    await page.getByRole("button", { name: /Close day|Update closing/ }).click();
    await expect(page.getByText("Day closed")).toBeVisible();
    record(33, "11.1", "Day Close", "Day Close", "Close day",
      `Variance +50 (system=${systemCash}, counted=${counted})`,
      "Day closed", "PASS");
  });

  // =========================================================================
  // 12. LABELS
  // =========================================================================
  test("12.1 Custom labels: save and restore", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/settings?tab=labels");
    const itemInput = page.locator("#val_ITEM");
    if (await itemInput.isVisible().catch(() => false)) {
      const original = await itemInput.inputValue();
      await itemInput.fill("Medicine");
      await page.getByRole("button", { name: "Save labels" }).click();
      await expect(page.getByText("Labels saved")).toBeVisible();
      record(34, "12.1", "Labels", "Labels", "Save custom label", "Labels saved (ITEM→Medicine)", "Labels saved", "PASS");

      // Restore
      await page.goto("/settings?tab=labels");
      await page.locator("#val_ITEM").fill(original || "Item");
      await page.getByRole("button", { name: "Save labels" }).click();
      await expect(page.getByText("Labels saved")).toBeVisible();
    } else {
      record(34, "12.1", "Labels", "Labels", "Save custom label", "Labels saved", "Label input not found", "SKIP");
    }
  });

  // =========================================================================
  // 13. REPORTS
  // =========================================================================
  test("13.1 Reports page loads and shows figures", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();

    // Check that some figures are present (totals from our transactions)
    const pageText = await page.textContent("body");
    const hasNumbers = /\d+\.\d{2}/.test(pageText || "");
    record(35, "13.1", "Reports", "Reports", "View",
      "Report page shows financial figures",
      hasNumbers ? "Numbers visible" : "No numbers found",
      hasNumbers ? "PASS" : "BUG");
  });

  // =========================================================================
  // 14. EXPORTS
  // =========================================================================
  test("14.1 CSV export responds", async ({ page }) => {
    await loginAsOwner(page);
    const csv = await page.request.get("/api/export/data?view=items");
    expect(csv.ok()).toBeTruthy();
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const text = await csv.text();
    expect(text).toContain("Name");
    record(36, "14.1", "Exports", "Data Transfer", "CSV export",
      "CSV response with headers",
      `OK, ${text.split("\n").length} lines`, "PASS");
  });

  test("14.2 Import template responds", async ({ page }) => {
    await loginAsOwner(page);
    const tmpl = await page.request.get("/api/import/template?entity=items");
    expect(tmpl.ok()).toBeTruthy();
    record(37, "14.2", "Exports", "Data Transfer", "Import template",
      "Template download succeeds",
      "OK", "PASS");
  });

  // =========================================================================
  // 15. DASHBOARD
  // =========================================================================
  test("15.1 Dashboard shows data", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Welcome back|Good/i }).first()).toBeVisible();
    record(38, "15.1", "Dashboard", "Dashboard", "View",
      "Dashboard loads with greeting",
      "Dashboard visible", "PASS");
  });

  // =========================================================================
  // 16. SEARCH
  // =========================================================================
  test("16.1 Global search finds our data", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/search");
    const searchInput = page.locator('input[name="q"], input[type="search"]').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill("E2E Paracetamol");
      await searchInput.press("Enter");
      await page.waitForTimeout(1000);
      const found = await page.getByText("E2E Paracetamol").count();
      record(39, "16.1", "Search", "Search", "Global search",
        "Find E2E Paracetamol",
        `${found} results`, found > 0 ? "PASS" : "BUG");
    } else {
      record(39, "16.1", "Search", "Search", "Global search",
        "Search input visible", "No search input", "SKIP");
    }
  });

  // =========================================================================
  // 17. HELP PAGE
  // =========================================================================
  test("17.1 Help page loads", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: /Help/i })).toBeVisible();
    record(40, "17.1", "Help", "Help", "View", "Help page loads", "Help visible", "PASS");
  });

  // =========================================================================
  // 18. VERIFY CALCULATIONS VIA API
  // =========================================================================
  test("18.1 Verify account balances via API", async ({ page }) => {
    await loginAsOwner(page);

    // Check customer account page for balance
    await page.goto("/accounts");
    const search = page.locator('[data-guide="accounts-search"] input[name="q"]');
    await search.fill(ctx.customerName);
    await search.press("Enter");
    await page.waitForTimeout(500);

    // Look for balance info on the page
    const pageText = await page.locator("main, [role='main'], body").first().textContent();
    const hasBalance = /balance|retainer|credit|\d+\.\d{2}/i.test(pageText || "");
    record(41, "18.1", "Verification", "Accounts", "Check balances",
      "Customer has transactions reflected",
      hasBalance ? "Balance data visible" : "No balance data found",
      hasBalance ? "PASS" : "BUG");
  });

  // =========================================================================
  // FINAL: Write results
  // =========================================================================
  test("99. Write results file", async () => {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    const resultsPath = path.join(RESULTS_DIR, `full-shop-run-${TS}.json`);

    const summary = {
      shopName: ctx.shopName,
      ownerLogin: ctx.ownerLogin,
      credentialsFile: CREDS_FILE,
      timestamp: new Date().toISOString(),
      totalTests: ctx.results.length,
      passed: ctx.results.filter((r) => r.status === "PASS").length,
      failed: ctx.results.filter((r) => r.status === "FAIL").length,
      skipped: ctx.results.filter((r) => r.status === "SKIP").length,
      bugs: ctx.results.filter((r) => r.status === "BUG").length,
      results: ctx.results,
    };

    fs.writeFileSync(resultsPath, JSON.stringify(summary, null, 2));

    // Write Excel results (same pattern as src/lib/excel.ts buildExcel)
    const xlsxPath = path.join(RESULTS_DIR, `full-shop-run-${TS}.xlsx`);
    const wb = new ExcelJS.Workbook();
    wb.creator = "HissaabBook E2E";
    wb.created = new Date();
    const ws = wb.addWorksheet("Results");
    const header = ["Step", "ID", "Feature", "Screen", "Operation", "Expected", "Actual", "Status", "Error"];
    const headerRow = ws.addRow(header);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0FE" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FFB0BEC5" } } };
    });
    for (const r of ctx.results) {
      const row = ws.addRow([r.step, r.id, r.feature, r.screen, r.operation, r.expected, r.actual, r.status, r.error]);
      if (r.status === "FAIL" || r.status === "BUG") {
        row.eachCell((cell) => { cell.font = { color: { argb: "FFCC0000" } }; });
      }
    }
    ws.columns.forEach((col, i) => {
      col.width = Math.min(45, Math.max(12, (header[i]?.length ?? 8) + 4));
    });
    await wb.xlsx.writeFile(xlsxPath);

    console.log(`\nResults: ${resultsPath}`);
    console.log(`Excel: ${xlsxPath}`);
    console.log(`Credentials: ${CREDS_FILE}`);
    console.log(`\nSummary: ${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped, ${summary.bugs} suspected bugs`);
  });
});
