import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("settings and account", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("settings tabs render", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await page.getByRole("link", { name: "Global settings" }).click();
    await expect(page.getByRole("heading", { name: "Global settings" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL(/tab=users/);
    await expect(page.getByRole("main").getByText("Users", { exact: true }).first()).toBeVisible();
  });

  test("labels is a settings tab and no longer under Insights", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator('aside a[href="/labels"]')).toHaveCount(0);
    await page.getByRole("main").getByRole("link", { name: "Labels" }).click();
    await expect(page).toHaveURL(/tab=labels/);
    await expect(page.locator("#val_ITEM")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save labels" })).toBeVisible();
  });

  test("old labels link opens the settings tab", async ({ page }) => {
    await page.goto("/labels");
    await expect(page).toHaveURL(/\/settings\?tab=labels/);
  });

  test("account page renders and validates password mismatch", async ({ page }) => {
    await page.goto("/account");
    await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();
    await page.locator("#currentPassword").fill("admin123");
    await page.locator("#newPassword").fill("newpass123");
    await page.locator("#confirmPassword").fill("different123");
    await page.locator("#confirmPassword").blur();
    await expect(page.getByText("Passwords do not match")).toBeVisible();
    await expect(page.getByRole("button", { name: "Change password" })).toBeDisabled();
  });
});
