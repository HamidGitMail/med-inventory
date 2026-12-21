import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test("login page renders and rejects bad credentials", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.locator("#loginName").fill("admin");
  await page.locator("#password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/Invalid login name or password|Too many failed sign-ins/i)).toBeVisible();
});

test("admin can sign in and land in the app", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard|\/admin/);
  await expect(page.getByRole("heading", { name: /Welcome back|Good (morning|afternoon|evening)/i }).first()).toBeVisible();
});
