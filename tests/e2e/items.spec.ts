import { test, expect } from "@playwright/test";
import { login, uniqueName, openEditorDrawer } from "./helpers";

test.describe("items", () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test("create, edit and delete an item", async ({ page }) => {
    const name = uniqueName("E2E Item");
    await page.goto("/items");
    const itemLabel = (await page.locator("h1").textContent())?.replace(/s$/i, "").trim() || "Item";
    await expect(page.getByRole("heading", { name: `${itemLabel}s` })).toBeVisible();
    await openEditorDrawer(page);

    await page.locator("#name").fill(name);
    await page.locator("#pack").fill("10*10");
    await page.locator("#manufacturer").fill("E2E Pharma");
    await page.locator("#location").fill("R1");
    await page.locator("#reorderLevel").fill("5");
    await page.getByRole("button", { name: "Add item" }).click();

    await expect(page.getByText("Item added")).toBeVisible();
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();

    // edit
    await page.getByRole("link", { name: `Edit ${name}` }).click();
    await expect(page.getByRole("heading", { name: `Edit ${itemLabel.toLowerCase()}` })).toBeVisible();
    await page.locator("#manufacturer").fill("E2E Pharma Updated");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Item updated")).toBeVisible();

    // delete (ConfirmSubmit uses a native <dialog>, not window.confirm)
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Item deleted")).toBeVisible();
    await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
  });

  test("validates duplicate name and required fields", async ({ page }) => {
    await page.goto("/items");
    await openEditorDrawer(page);
    // required
    await page.locator("#name").fill("");
    await page.locator("#name").blur();
    const itemLabel = (await page.locator("h1").textContent())?.replace(/s$/i, "").trim() || "Item";
    await expect(page.getByText(`${itemLabel} name is required`)).toBeVisible();

    // duplicate (seeded item)
    await page.locator("#name").fill("Paracetamol 500mg");
    await expect(page.getByText("An item with that name already exists")).toBeVisible();
  });
});
