import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "stock",
  title: "Stock",
  purpose:
    "View on-hand stock quantities, batch expiry dates, movement history and near-expiry returnable stock. Use the reconciliation form to adjust quantities after a physical count.",
  permissions: "Requires STOCK read access to view, write access to reconcile.",
  fields: [
    { field: "Item", meaning: "Product name", required: false, rules: "Search by item or batch", example: "Paracetamol" },
    { field: "Batch", meaning: "Batch identifier from bills", required: false, rules: "Each batch has its own quantity and expiry", example: "A12" },
    { field: "Quantity", meaning: "On-hand stock count", required: false, rules: "Bills add stock, invoices deduct stock", example: "100" },
    { field: "Units", meaning: "Calculated from qty × pack", required: false, rules: "Pack format determines unit count", example: "1000" },
    { field: "Expiry", meaning: "Batch expiry date", required: false, rules: "Set when recording a bill line", example: "2027-06-15" },
    { field: "MRP", meaning: "Maximum retail price for the batch", required: false, rules: "Set on bill lines", example: "Rs 10.00" },
    { field: "Reconcile: Item", meaning: "Item to adjust", required: true, rules: "Select from catalogue", example: "Paracetamol" },
    { field: "Reconcile: Batch", meaning: "Optional batch to adjust", required: false, rules: "Blank adjusts overall item stock", example: "A12" },
    { field: "Reconcile: New qty", meaning: "Physical count quantity", required: true, rules: "Must be a valid number", example: "95" },
  ],
  howItWorks: [
    "Search by item or batch name.",
    "The on-hand table shows all items with batch, quantity, units, expiry and MRP.",
    "Click an item name to view its movement history — purchases and sales with dates, batch, quantity and amount.",
    "Recent reconciliations show previous manual adjustments.",
    "Near-expiry returnable stock lists batches expiring within 180 days that have a known last distributor.",
    "To reconcile: select the item, optional batch, enter the physical count quantity, then submit.",
    "The system records the adjustment with an audit trail.",
  ],
  businessRules:
    `Stock flow:
• Bills ADD stock (item + batch + qty + expiry + MRP).
• Invoices DEDUCT stock (item + batch + qty).
• Credit notes RETURN stock.
• Reconciliation sets the absolute quantity.

Reconciliation:
• Records the difference between system qty and physical count.
• Creates an audit trail entry.
• Does not affect invoices or bills — it's a manual adjustment.

Near-expiry returnable stock:
• Batches expiring within 180 days of today.
• Only shown if the batch has a known last distributor (from the most recent bill).
• Helps you plan returns to distributors before expiry.`,
  workflow: `flowchart TD
    A[Bills] -->|Add stock| B[On-hand stock]
    C[Invoices] -->|Deduct stock| B
    D[Credit notes] -->|Return stock| B
    B --> E{Physical count matches?}
    E -->|Yes| F[No action needed]
    E -->|No| G[Reconcile stock]
    G --> H[Audit trail recorded]`,
  commonErrors: [
    { error: "Stock could not be reconciled", meaning: "Server error during reconciliation", fix: "Try again. If persistent, check that the item exists." },
  ],
  relatedScreens: [
    { href: "/bills", label: "Bills", why: "Bills add stock" },
    { href: "/invoices", label: "Invoices", why: "Invoices deduct stock" },
    { href: "/items", label: "Items", why: "Reorder levels trigger low-stock alerts" },
    { href: "/dashboard", label: "Dashboard", why: "Stock alerts shown on dashboard" },
  ],
};

export default help;
