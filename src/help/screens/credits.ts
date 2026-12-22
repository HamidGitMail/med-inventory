import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "credits",
  title: "Distributor Credits",
  purpose:
    "Track distributor credit balances separately from normal payments. Receive credits, apply them to open bills, or refund unused credit amounts.",
  permissions: "Requires CREDITS read to view, write to create, delete to remove.",
  fields: [
    { field: "Transaction type", meaning: "Receive, Apply or Refund", required: true, rules: "Receive adds balance, Apply reduces balance against bills, Refund returns balance", example: "Receive credit" },
    { field: "Distributor", meaning: "Account holding the credit", required: true, rules: "Must be a Distributor-type account", example: "ABC Pharma Ltd" },
    { field: "Amount", meaning: "Transaction amount", required: true, rules: "Must be > 0. Apply and Refund cannot exceed available credit balance.", example: "3000" },
    { field: "Date", meaning: "Transaction date", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Allocations", meaning: "Bills to apply credit against", required: false, rules: "Required for Apply. Each allocation cannot exceed bill balance.", example: "Bill INV-001: Rs 2000" },
    { field: "Receipt number", meaning: "External reference", required: false, rules: "Max 50 chars", example: "CRD-001" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Max 2000 chars", example: "Credit for returned goods" },
  ],
  howItWorks: [
    "Search by distributor or reference. Filter by date range.",
    "Summary shows credited, debited and net credit effect.",
    "Receive credit to add balance from a distributor.",
    "Apply credit to allocate balance to open bills.",
    "Refund credit to return unused balance.",
    "For Apply: select bills and enter amounts.",
    "Deleting reverses the transaction — blocked if credit has been used.",
  ],
  businessRules:
    `Identical to Retainers but for distributors and bills instead of customers and invoices.
• Receive: available credit increases.
• Apply: requires bill allocations. Balance and bill balances decrease.
• Refund: available credit decreases.
• Cannot delete if the credit has been applied.`,
  workflow: `flowchart TD
    A[Receive credit] --> B[Balance increases]
    B --> C{Apply?}
    C -->|Yes| D[Apply to bills]
    D --> E[Balance & bill balances decrease]
    C -->|Refund| F[Refund]
    F --> G[Balance decreases]`,
  commonErrors: [
    { error: "Exceeds available credit", meaning: "Amount is more than the distributor's current credit balance", fix: "Reduce the amount or receive more credit first" },
    { error: "Apply an amount to at least one bill", meaning: "Apply type with no bill allocations", fix: "Select bills and enter amounts" },
    { error: "This credit has already been used", meaning: "Cannot delete — credit was applied to bills", fix: "Reverse the application first" },
  ],
  relatedScreens: [
    { href: "/payments", label: "Payments", why: "Unused distributor payments can become credit balance" },
    { href: "/bills", label: "Bills", why: "Credits are applied to open bills" },
    { href: "/accounts", label: "Accounts", why: "Credit balance shown in account statement" },
  ],
};

export default help;
