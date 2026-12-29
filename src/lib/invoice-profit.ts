/** Live profit estimate for invoice lines, using the same cost rule as reports:
 *  the most recent purchase rate for the same item and batch (hb_item_last_cost).
 *  Revenue excludes GST; cost includes free units given with the line.
 */

export const MIN_PROFIT_PCT = 5;

const round2 = (value: number) => Math.round(value * 100) / 100;

export type ProfitInputLine = {
  itemName: string;
  qty: number;
  free?: number | null;
  rate: number;
  vat?: number;
  costRate: number | null | undefined;
};

export type ProfitLine = {
  sales: number;
  cost: number | null;
  profit: number | null;
  pct: number | null;
  belowMin: boolean;
};

export type InvoiceProfit = {
  lines: ProfitLine[];
  /** Revenue and cost of priced lines with a known purchase cost. */
  sales: number;
  cost: number;
  profit: number;
  pct: number | null;
  /** Priced lines whose purchase cost is not recorded yet. */
  missingCostCount: number;
  belowMinLineCount: number;
  belowMin: boolean;
  hasCostData: boolean;
};

export function computeInvoiceProfit(
  input: ProfitInputLine[],
  minPct = MIN_PROFIT_PCT,
): InvoiceProfit {
  let sales = 0;
  let cost = 0;
  let missingCostCount = 0;
  let belowMinLineCount = 0;

  const lines: ProfitLine[] = input.map((line) => {
    const billableQty = Math.max(line.qty - (line.free ?? 0), 0);
    const vatMul = 1 + (line.vat ?? 0) / 100;
    const lineSales = round2(billableQty * line.rate * vatMul);
    const priced = Boolean(line.itemName.trim()) && line.qty > 0 && line.rate > 0;
    const costRate = line.costRate != null && line.costRate > 0 ? line.costRate : null;

    if (!priced) return { sales: lineSales, cost: null, profit: null, pct: null, belowMin: false };
    if (costRate == null) {
      missingCostCount += 1;
      return { sales: lineSales, cost: null, profit: null, pct: null, belowMin: false };
    }

    // costRate already includes purchase tax (from hb_item_last_cost)
    const lineCost = round2(line.qty * costRate);
    const lineProfit = round2(lineSales - lineCost);
    const linePct = lineSales > 0 ? round2((lineProfit / lineSales) * 100) : null;
    const belowMin = linePct != null && linePct < minPct;
    if (belowMin) belowMinLineCount += 1;
    sales = round2(sales + lineSales);
    cost = round2(cost + lineCost);
    return { sales: lineSales, cost: lineCost, profit: lineProfit, pct: linePct, belowMin };
  });

  const profit = round2(sales - cost);
  const pct = sales > 0 ? round2((profit / sales) * 100) : null;
  const hasCostData = sales > 0;

  return {
    lines,
    sales,
    cost,
    profit,
    pct,
    missingCostCount,
    belowMinLineCount,
    belowMin: hasCostData && ((pct != null && pct < minPct) || belowMinLineCount > 0),
    hasCostData,
  };
}
