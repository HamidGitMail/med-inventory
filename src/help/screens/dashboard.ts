import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "dashboard",
  title: "Dashboard",
  purpose:
    "The dashboard is your home screen. It shows a live snapshot of catalogue size, sales and purchase counts, cash position, stock alerts and recent catalogue changes. Use the quick-action buttons to jump straight to creating invoices, items, payments or logging expenses.",
  permissions: "Requires DASHBOARD read access. All roles that can read the dashboard see it.",
  fields: [
    { field: "KPI cards", meaning: "Items, Groups, Accounts, Invoices, Bills, Payments counts", required: false, rules: "Click any card to open that module", example: "Items: 42" },
    { field: "Stock alerts", meaning: "Expired batches, near-expiry batches, low-stock items", required: false, rules: "Controlled by ExpiryAlertBefore and LowStockAlert global settings", example: "Paracetamol · Batch A12 — Expired 15 Dec 2026" },
    { field: "Expiry value at risk", meaning: "Total MRP and cost value of expired + expiring-soon stock", required: false, rules: "Uses ExpiryAlertBefore setting (default 30 days)", example: "Expired Rs 1,200 · Expiring Rs 3,500" },
    { field: "Trend charts", meaning: "Sales and purchase activity over last 6 months", required: false, rules: "Loaded from getDashboardCharts", example: "Bar chart of monthly totals" },
    { field: "Recently updated items", meaning: "Last 5 items changed in the catalogue", required: false, rules: "Shows name, group, pack and updated date", example: "Amoxicillin · Antibiotics · 25 Dec 2026" },
  ],
  howItWorks: [
    "Open HissaabBook and you land here after login (or after selecting a shop).",
    "The KPI cards count all items, groups, accounts, invoices, bills and payments in the current shop.",
    "Stock alerts show expired batches first, then near-expiry, then low-stock. Only the top 6 are listed; click 'Review stock' to see all.",
    "Expiry value at risk summarises the financial exposure from expired and expiring stock, broken down by MRP and cost.",
    "The trend charts show monthly sales and purchase totals for the last 6 months.",
    "Recently updated items list the last 5 catalogue changes. Use 'View all' to open the Items screen.",
    "Quick actions at the top take you to New invoice, Add item, Record payment and Expenses (with current expense total).",
  ],
  businessRules:
    `Stock alert thresholds are controlled by two global settings:
• ExpiryAlertBefore (days): batches expiring within this window appear as "Expiring soon". Default: 30.
• LowStockAlert (threshold): items with on-hand stock at or below this number are flagged. Default: 0 (disabled).

Expiry value at risk is calculated using ExpiryAlertBefore and shows four values:
• Expired value: total value of batches past their expiry date.
• Expiring soon value: total value of batches within the alert window.
• Total at risk (MRP): combined MRP of all at-risk batches.
• Total at risk (cost): combined cost of all at-risk batches.

Example: ExpiryAlertBefore = 30, today is 22 Dec 2026.
A batch expiring 20 Dec 2026 is "Expired".
A batch expiring 15 Jan 2027 is "Expiring soon" (24 days left < 30).
A batch expiring 15 Feb 2027 is not at risk.`,
  workflow: `flowchart TD
    A[Open app] --> B[Dashboard]
    B --> C{Quick actions}
    C --> D[New invoice]
    C --> E[Add item]
    C --> F[Record payment]
    C --> G[Expenses]
    B --> H[Review stock alerts]
    B --> I[View reports]`,
  statuses: [],
  commonErrors: [
    { error: "Dashboard shows zero counts", meaning: "No data has been entered yet, or the shop has no records", fix: "Add items, accounts, and start creating invoices and bills" },
    { error: "Stock alerts not appearing", meaning: "ExpiryAlertBefore or LowStockAlert is 0 or stock has no expiry dates", fix: "Set ExpiryAlertBefore > 0 in Settings > Global settings and ensure bills have expiry dates on batches" },
  ],
  relatedScreens: [
    { href: "/items", label: "Items", why: "Manage the product catalogue shown in KPI cards" },
    { href: "/invoices", label: "Invoices", why: "Create sales invoices via quick action" },
    { href: "/payments", label: "Payments", why: "Record payments via quick action" },
    { href: "/stock", label: "Stock", why: "Review and act on stock alerts" },
    { href: "/settings", label: "Settings", why: "Configure alert thresholds and shop defaults" },
    { href: "/reports", label: "Reports", why: "Deep analysis of sales, purchases and stock" },
  ],
};

export default help;
