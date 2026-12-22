import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "reports",
  title: "Reports",
  purpose:
    "Analyse sales, purchases, stock, tax and profitability for any date range. Switch between views: Overview, Item sales, Stock valuation, GST/HSN, GSTR-1, Ageing, Day book, Profit & loss, Dead stock and Top margin.",
  permissions: "Requires REPORTS read access.",
  fields: [
    { field: "Report view", meaning: "Which report to show", required: true, rules: "Tabs: Overview, Item sales, Stock valuation, GST/HSN, GSTR-1, Ageing, Day book, Profit & loss, Dead stock, Top margin", example: "Overview" },
    { field: "Date range", meaning: "Period to analyse", required: false, rules: "Presets: Today, This month, Last month, This year, Last year. Custom From-To also available.", example: "This month" },
    { field: "Custom From", meaning: "Start date for custom range", required: false, rules: "GSTR-1 requires a date range before generating", example: "2026-12-01" },
    { field: "Custom To", meaning: "End date for custom range", required: false, rules: "Must be on or after From date", example: "2026-12-31" },
  ],
  howItWorks: [
    "Select a report view using the tabs.",
    "Choose a date preset or enter a custom date range.",
    "The report loads automatically with the selected parameters.",
    "Export the current view as CSV or Excel, or open print view for PDF.",
    "Date range and view are encoded in the URL — bookmarkable and shareable.",
  ],
  businessRules:
    `Reports are read-only summaries of transaction data.
• Overview: total sales, purchases, payments received/made, expenses.
• Item sales: quantity and value sold per item.
• Stock valuation: current stock value at cost and MRP.
• GST/HSN: tax summary by HSN code.
• GSTR-1: GST return format — requires a date range.
• Ageing: overdue balances by credit days.
• Day book: daily transaction log.
• Profit & loss: revenue − cost of goods − expenses.
• Dead stock: items with no sales in the period.
• Top margin: items with highest profit margin.

Reports reflect saved data only — unsaved changes are not included.`,
  workflow: `flowchart LR
    A[Select view] --> B[Choose date range]
    B --> C[View report]
    C --> D[Export or Print]`,
  commonErrors: [
    { error: "No data for this period", meaning: "No transactions exist in the selected date range", fix: "Widen the date range or check that transactions have been recorded" },
  ],
  relatedScreens: [
    { href: "/invoices", label: "Invoices", why: "Sales data feeds into reports" },
    { href: "/bills", label: "Bills", why: "Purchase data feeds into reports" },
    { href: "/expenses", label: "Expenses", why: "Expense data feeds into P&L" },
    { href: "/stock", label: "Stock", why: "Stock valuation uses current on-hand data" },
  ],
};

export default help;
