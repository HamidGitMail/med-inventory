import { test } from "@playwright/test";
import { login, openEditorDrawer } from "./helpers";

async function selectByCode(page: import("@playwright/test").Page, selector: string, code: string) {
  const value = await page.locator(selector).evaluate((el: HTMLSelectElement, code) => {
    const opt = Array.from(el.options).find((o) => o.textContent?.includes(code));
    return opt?.value ?? "";
  }, code);
  await page.locator(selector).selectOption(value);
}

test("repro credit apply error", async ({ page }) => {
  page.on("pageerror", (err) => console.log("PAGEERROR:", err.message, err.stack?.slice(0, 600)));
  page.on("console", (msg) => { if (msg.type() === "error") console.log("CONSOLE ERROR:", msg.text().slice(0, 600)); });
  await login(page);
  await page.goto("/credits?new=1");
  await page.waitForTimeout(1500);
  await openEditorDrawer(page);
  await page.locator("#kind").selectOption("APPLY");
  await selectByCode(page, "#accountId", "D-0001");
  await page.waitForTimeout(1200);
  console.log("BEFORE FILL KIND:", await page.locator("#kind").inputValue());
  console.log("BEFORE FILL SAVE:", (await page.locator('[data-guide="credits-save"]').innerText()));
  await page.getByRole("spinbutton", { name: /Apply to 3/ }).first().fill("10");
  await page.waitForTimeout(1500);
  console.log("AFTER FILL URL:", page.url());
  console.log("AFTER FILL FORM COUNT:", await page.locator('[data-guide="credits-save"]').count());
  console.log("AFTER FILL BODY:", (await page.locator("main").innerText()).slice(-1600));
});
