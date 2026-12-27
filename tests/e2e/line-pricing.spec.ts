import { test, expect } from "@playwright/test";
import { itemPrice, lineDiscountPct, lineSavings, priceFromStored, repriceLine } from "../../src/lib/line-pricing";
import { login, gridRows, openEditorDrawer } from "./helpers";

const blank = { mrp: "", rate: "", discount: "0" };
const listed = { mrp: "100", rate: "100", discount: "0" };

test.describe("MRP, rate and discount rules", () => {
  test("a picked item has rate equal to MRP", () => {
    expect(itemPrice(120, 0, 0)).toMatchObject({ mrp: "120", rate: "120", discount: "0" });
    expect(itemPrice(120, 0, 10)).toMatchObject({ rate: "108", discount: "10" });
    expect(itemPrice(120, 90, 0)).toMatchObject({ rate: "90", discount: "25" });
    expect(itemPrice(0, 0, 10)).toMatchObject({ mrp: "", rate: "" });
  });

  test("rate and discount recalculate each other", () => {
    expect(repriceLine(listed, { rate: "80" })).toMatchObject({ rate: "80", discount: "20" });
    expect(repriceLine(listed, { discount: "15" })).toMatchObject({ rate: "85", discount: "15" });
    expect(repriceLine(listed, { rate: "110" }).discount).toBe("0");
    expect(repriceLine(listed, { discount: "150" })).toMatchObject({ rate: "0", discount: "100" });
    expect(repriceLine({ ...listed, rate: "80", discount: "20" }, { discount: "" }).rate).toBe("100");
  });

  test("without an MRP the old rate becomes the list price", () => {
    const first = repriceLine({ ...blank, rate: "200" }, { discount: "1" });
    expect(repriceLine(first, { discount: "10" })).toMatchObject({ mrp: "200", rate: "180" });
  });

  test("typing an MRP keeps a rate the user entered", () => {
    let line = repriceLine(blank, { rate: "80" });
    for (const mrp of ["1", "10", "100"]) line = repriceLine(line, { mrp });
    expect(line).toMatchObject({ rate: "80", discount: "20" });
    expect(repriceLine(listed, { mrp: "150" }).rate).toBe("150");
  });

  test("older lines fold their discount into the rate", () => {
    const line = priceFromStored({ mrp: "", rate: "100", discount: "10" });
    expect(line).toMatchObject({ mrp: "100", rate: "90", discount: "10" });
    expect(lineDiscountPct(100, 90, 0)).toBe(10);
    expect(lineSavings("100", "90", 3)).toBe(30);
  });
});

for (const screen of [
  { path: "/invoices", list: "invoice-items", item: "Paracetamol 500mg", rate: 1, discount: 3, vat: 4 },
  { path: "/bills", list: "bill-items", item: "Amoxicillin 250mg", rate: 2, discount: 3, vat: 4 },
]) {
  test(`${screen.path}: rate and discount stay in step and GST applies after discount`, async ({ page }) => {
    await login(page);
    await page.goto(screen.path);
    await openEditorDrawer(page);
    const row = gridRows(page).first();
    await row.locator(`input[list="${screen.list}"]`).fill(screen.item);
    await page.waitForTimeout(500);
    const nums = row.locator('input[type="number"]');
    // Bills have an editable MRP; invoices take it from the item, else the rate is the base.
    if (screen.path === "/bills") await nums.nth(1).fill("100");
    await nums.nth(0).fill("1");
    await nums.nth(screen.rate).fill("100");
    await nums.nth(screen.discount).fill("10");
    await expect(nums.nth(screen.rate)).toHaveValue("90");
    await nums.nth(screen.vat).fill("10");
    await expect(row).toContainText("99.00");
  });
}

test("bills never invent an MRP from a rate", () => {
  const bill = { keepMrpBlank: true };
  const picked = itemPrice(0, 70, 10, bill);
  expect(picked).toMatchObject({ mrp: "", rate: "63", discount: "10" });
  // Discount edits work from the remembered list price, even after 100%.
  const free = repriceLine(picked, { discount: "100" }, bill);
  expect(repriceLine(free, { discount: "20" }, bill)).toMatchObject({ mrp: "", rate: "56" });
  // Typing the real MRP keeps the purchase rate.
  let line = picked;
  for (const mrp of ["1", "10", "100"]) line = repriceLine(line, { mrp }, bill);
  expect(line).toMatchObject({ mrp: "100", rate: "63", discount: "37" });
  expect(repriceLine({ mrp: "", rate: "200", discount: "0" }, { discount: "10" }, bill)).toMatchObject({ mrp: "", rate: "180" });
  expect(priceFromStored({ mrp: "", rate: "100", discount: "10" }, bill)).toMatchObject({ mrp: "", rate: "90", discount: "0" });
  expect(itemPrice(100, 70, 0, bill)).toMatchObject({ mrp: "100", rate: "70", discount: "30" });
});
