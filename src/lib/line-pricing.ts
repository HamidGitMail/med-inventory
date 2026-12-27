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
  /** Undiscounted price of a line whose MRP is left blank. Form state only, never saved. */
  listPrice?: number;
};

export type PricingOptions = {
  /**
   * Set on bills, where the line MRP is written to stock: a default or undiscounted rate
   * (often the purchase price) must never be filled in as the MRP.
   */
  keepMrpBlank?: boolean;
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
export function repriceLine<T extends PriceFields>(
  row: T,
  patch: Partial<PriceFields>,
  { keepMrpBlank = false }: PricingOptions = {},
): T {
  const next: T = { ...row, ...patch };
  const mrp = num(next.mrp);

  if ("rate" in patch && "discount" in patch) {
    // Both supplied together: an item change resetting or filling the price.
    next.rateTyped = false;
    next.listPrice = undefined;
  } else if ("rate" in patch) {
    next.listPrice = undefined;
    next.rateTyped = next.rate !== "";
    next.discount = next.rate === "" ? "0" : discountFor(mrp, num(next.rate));
  } else if ("discount" in patch) {
    if (next.discount !== "" && num(next.discount) !== clampPct(num(next.discount))) {
      next.discount = String(clampPct(num(next.discount)));
    }
    // Without an MRP the undiscounted rate is the list price. Invoices keep it as the MRP
    // so the discount survives saving; bills only remember it while the form is open.
    const previous = clampPct(num(row.discount));
    const list =
      mrp > 0 ? mrp : row.listPrice ?? (previous < 100 ? num(row.rate) / (1 - previous / 100) : 0);
    if (list > 0) {
      next.rate = rateFor(list, num(next.discount));
      // On a bill without an MRP the rate is the cost, so a later MRP must not replace it.
      next.rateTyped = keepMrpBlank && mrp <= 0;
      if (mrp <= 0) {
        if (keepMrpBlank) next.listPrice = list;
        else if (num(next.discount) > 0) next.mrp = text(list);
      }
    }
  } else if ("mrp" in patch && mrp > 0) {
    if (next.rateTyped) next.discount = discountFor(mrp, num(next.rate));
    else next.rate = rateFor(mrp, num(next.discount));
  }
  return next;
}

/** Price of a newly picked item: rate equals MRP unless a default rate or discount applies. */
export function itemPrice(
  mrp: number,
  defaultRate: number,
  defaultDiscount: number,
  { keepMrpBlank = false }: PricingOptions = {},
): PriceFields {
  const list = mrp > 0 ? mrp : defaultRate;
  if (!(list > 0)) return { mrp: "", rate: "", discount: "0", rateTyped: false };
  const rate =
    defaultRate > 0 && defaultRate < list ? text(defaultRate) : rateFor(list, defaultDiscount);
  const discount = discountFor(list, num(rate));
  if (keepMrpBlank && !(mrp > 0)) return { mrp: "", rate, discount, rateTyped: true, listPrice: list };
  return { mrp: text(list), rate, discount, rateTyped: false, listPrice: undefined };
}

/**
 * Converts a saved line for editing. Lines saved before this rule kept the undiscounted
 * rate plus a discount %, so the discount is folded into the rate (same amount payable).
 */
export function priceFromStored<T extends PriceFields>(
  line: T,
  { keepMrpBlank = false }: PricingOptions = {},
): T {
  if (line.rate === "") return { ...line, rateTyped: false };
  const stored = clampPct(num(line.discount));
  const rate = round2(num(line.rate) * (1 - stored / 100));
  const mrp = num(line.mrp) > 0 ? num(line.mrp) : stored > 0 && !keepMrpBlank ? num(line.rate) : 0;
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

/**
 * Unit rate of a saved customer credit note line. Only MRP, discount %, GST % and the line
 * amount are stored, so the rate is worked back from the amount; using the MRP instead
 * would raise the credit when a discounted note is edited.
 */
export function creditNoteRate(line: {
  qty: unknown;
  mrp: unknown;
  discount: unknown;
  vat: unknown;
  amount: unknown;
}): number {
  const qty = num(line.qty);
  const mrp = num(line.mrp);
  const vat = num(line.vat);
  const discount = num(line.discount);
  const amount = num(line.amount);
  const factor = qty * (1 + vat / 100) * (1 - discount / 100);
  // A fully discounted line is worth nothing at any rate.
  if (!(factor > 0)) return mrp;

  // Same rounding steps as hb_customer_credit_note_save.
  const amountAt = (rate: number) => {
    const gross = round2(qty * rate);
    const tax = round2((gross * vat) / 100);
    return round2(gross + tax - round2(((gross + tax) * discount) / 100));
  };
  const exact = amount / factor;
  const near = round2(exact);
  const rounded = [mrp, near, round2(near + 0.01), round2(near - 0.01)].find((rate) => rate > 0 && amountAt(rate) === amount);
  return rounded ?? Math.round(exact * 10000) / 10000;
}
