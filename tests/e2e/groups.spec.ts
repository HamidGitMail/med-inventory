import { test, expect } from "@playwright/test";
import { login, uniqueName, openEditorDrawer } from "./helpers";

test.describe("groups", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("create and delete a group", async ({ page }) => {
    const name = uniqueName("E2E Group");
    await page.goto("/groups");
    await expect(page.getByRole("heading", { name: "Groups" })).toBeVisible();
    await openEditorDrawer(page);

    await page.locator("#name").fill(name);
    await page.locator("#domain").selectOption("ITEM");
    await page.locator("#description").fill("Created by e2e");
    await page.getByRole("button", { name: "Add group" }).click();

    await expect(page.getByText("Group added")).toBeVisible();
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();

    // ConfirmSubmit uses a native <dialog>, not window.confirm
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Group deleted")).toBeVisible();
  });
});
