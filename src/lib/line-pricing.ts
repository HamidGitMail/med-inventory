/**
 * MRP / rate / discount rules for invoice and bill lines.
 *
 * `rate` is the price per unit after discount and the discount is the gap between MRP and
 * rate, so GST is charged on qty × rate. Documents are saved with a line discount of 0
 * (the database would otherwise take it off a second time); the percentage shown on
 * screen and in print is derived from MRP and rate.
 */
export type PriceFields = {
  mrp: string;
  rate: string;
  discount: string;
  /** The user entered the rate, so a later MRP change must not overwrite it. */
  rateTyped?: boolean;
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const clampPct = (value: number) => Math.min(Math.max(value, 0), 100);
const text = (value: number) => String(round2(value));

const rateFor = (mrp: number, discount: number) => text(mrp * (1 - clampPct(discount) / 100));
const discountFor = (mrp: number, rate: number) =>
  mrp > 0 && rate < mrp ? text(clampPct(((mrp - rate) / mrp) * 100)) : "0";

/** Recalculates the other price fields after the user (or an item pick) changes one. */
export function repriceLine<T extends PriceFields>(row: T, patch: Partial<PriceFields>): T {
  const next: T = { ...row, ...patch };
  const mrp = num(next.mrp);

  if ("rate" in patch && "discount" in patch) {
    // Both supplied together: an item change resetting or filling the price.
    next.rateTyped = false;
  } else if ("rate" in patch) {
    next.rateTyped = next.rate !== "";
    next.discount = next.rate === "" ? "0" : discountFor(mrp, num(next.rate));
  } else if ("discount" in patch) {
    if (next.discount !== "" && num(next.discount) !== clampPct(num(next.discount))) {
      next.discount = String(clampPct(num(next.discount)));
    }
    // Without an MRP the undiscounted rate is the list price; keep it as the MRP so the
    // discount survives saving.
    const previous = clampPct(num(row.discount));
    const list = mrp > 0 ? mrp : previous < 100 ? num(row.rate) / (1 - previous / 100) : 0;
    if (list > 0) {
      next.rateTyped = false;
      next.rate = rateFor(list, num(next.discount));
      if (mrp <= 0 && num(next.discount) > 0) next.mrp = text(list);
    }
  } else if ("mrp" in patch && mrp > 0) {
    if (next.rateTyped) next.discount = discountFor(mrp, num(next.rate));
    else next.rate = rateFor(mrp, num(next.discount));
  }
  return next;
}

/** Price of a newly picked item: rate equals MRP unless a default rate or discount applies. */
export function itemPrice(mrp: number, defaultRate: number, defaultDiscount: number): PriceFields {
  const list = mrp > 0 ? mrp : defaultRate;
  if (!(list > 0)) return { mrp: "", rate: "", discount: "0", rateTyped: false };
  const rate =
    defaultRate > 0 && defaultRate < list ? text(defaultRate) : rateFor(list, defaultDiscount);
  return { mrp: text(list), rate, discount: discountFor(list, num(rate)), rateTyped: false };
}

/**
 * Converts a saved line for editing. Lines saved before this rule kept the undiscounted
 * rate plus a discount %, so the discount is folded into the rate (same amount payable).
 */
export function priceFromStored<T extends PriceFields>(line: T): T {
  if (line.rate === "") return { ...line, rateTyped: false };
  const stored = clampPct(num(line.discount));
  const rate = round2(num(line.rate) * (1 - stored / 100));
  const mrp = num(line.mrp) > 0 ? num(line.mrp) : stored > 0 ? num(line.rate) : 0;
  return {
    ...line,
    mrp: mrp > 0 ? text(mrp) : line.mrp,
    rate: text(rate),
    discount: discountFor(mrp, rate),
    rateTyped: true,
  };
}

/** Discount % to display for a saved line (old lines carry their own percentage). */
export function lineDiscountPct(mrp: unknown, rate: unknown, stored: unknown): number {
  if (num(stored) > 0) return num(stored);
  if (rate === null || rate === undefined || rate === "") return 0;
  return num(discountFor(num(mrp), num(rate)));
}

/** Money saved against MRP on the billable quantity, for information only. */
export function lineSavings(mrp: unknown, rate: unknown, billableQty: number): number {
  const gap = num(mrp) - num(rate);
  return num(mrp) > 0 && rate !== "" && gap > 0 ? round2(gap * billableQty) : 0;
}
