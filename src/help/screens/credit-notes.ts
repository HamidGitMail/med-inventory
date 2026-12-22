import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "credit-notes",
  title: "Customer Credit Notes",
  purpose:
    "Record returns and adjustments that reduce what a customer owes. Each credit note has line items for returned products, reduces the customer's balance and returns stock to inventory.",
  permissions: "Requires CREDIT_NOTES read access to view, write to create/edit, delete to remove. Stock is returned when a credit note is saved.",
  fields: [
    { field: "Customer", meaning: "Account receiving the credit", required: true, rules: "Must be a Customer-type account. Quick credit notes use a synthetic account.", example: "Hamid Pharma" },
    { field: "Quick credit note", meaning: "Toggle for walk-in customer", required: false, rules: "When on, requires client name and phone instead of linked account", example: "On" },
    { field: "Client name", meaning: "Walk-in customer name (Quick)", required: true, rules: "Required when Quick is on", example: "Walk-in customer" },
    { field: "Client phone", meaning: "Walk-in customer phone (Quick)", required: true, rules: "Required when Quick is on", example: "9876543210" },
    { field: "Note date", meaning: "Date of the return/adjustment", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Free text", example: "Damaged goods returned" },
    { field: "Line items", meaning: "Returned products", required: true, rules: "At least one line required. Each: item, qty, rate, discount %, GST %.", example: "Paracetamol × 5 @ Rs 5" },
  ],
  howItWorks: [
    "Filter by All, Unpaid or Paid. Search by note number or customer.",
    "Click 'New credit note' to start.",
    "Choose linked customer or toggle Quick for a walk-in.",
    "Add returned item lines with quantity, rate, discount and GST.",
    "Save — the credit amount reduces the customer's balance and stock is returned.",
    "The credit note number is auto-generated.",
    "Edit or delete via row actions.",
  ],
  businessRules:
    `Credit calculation:
• Credit amount = sum of all line amounts (qty × rate − discount + GST per line).
• The credit reduces what the customer owes — their balance drops by the credit amount.

Allowed items:
• If the customer has an allowed-items list, only those items can appear on credit note lines.

Stock return:
• Saving a credit note returns the line item quantities to stock.
• Deleting a credit note reverses the stock return.

Quick credit notes:
• Use the synthetic QuickInvoice account. Walk-in details (name, phone, address) stored separately.`,
  workflow: `flowchart TD
    A[New credit note] --> B{Quick?}
    B -->|No| C[Select customer]
    B -->|Yes| D[Enter walk-in details]
    C --> E[Add returned items]
    D --> E
    E --> F[Save credit note]
    F --> G[Customer balance reduced]
    F --> H[Stock returned]`,
  statuses: [
    { status: "Unpaid", meaning: "Credit note has remaining balance", transitions: "Settled through payments or adjustments" },
    { status: "Paid", meaning: "Credit note fully settled", transitions: "Reopened if related payment is deleted" },
  ],
  commonErrors: [
    { error: "Add at least one line", meaning: "No returned items added", fix: "Add at least one item line" },
    { error: "Choose a customer", meaning: "No customer selected and not in Quick mode", fix: "Select a customer or toggle Quick mode" },
    { error: "Quick credit note needs name and phone", meaning: "Quick mode on but missing details", fix: "Enter the client name and phone number" },
    { error: "Items not allowed for this account", meaning: "Customer has item restrictions", fix: "Check the customer's allowed items list" },
  ],
  relatedScreens: [
    { href: "/accounts", label: "Accounts", why: "Customer balance is updated by credit notes" },
    { href: "/invoices", label: "Invoices", why: "Credit notes often relate to previous invoices" },
    { href: "/stock", label: "Stock", why: "Returned items go back to stock" },
  ],
};

export default help;
