import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "retainers",
  title: "Customer Retainers",
  purpose:
    "Track customer retainer (advance) balances separately from normal payments. Receive retainers, apply them to open invoices, or refund unused retainer amounts.",
  permissions: "Requires RETAINERS read to view, write to create, delete to remove.",
  fields: [
    { field: "Transaction type", meaning: "Receive, Apply or Refund", required: true, rules: "Receive adds balance, Apply reduces balance against invoices, Refund returns balance to customer", example: "Receive retainer" },
    { field: "Customer", meaning: "Account holding the retainer", required: true, rules: "Must be a Customer-type account", example: "Hamid Pharma" },
    { field: "Amount", meaning: "Transaction amount", required: true, rules: "Must be > 0. Apply and Refund cannot exceed available retainer balance.", example: "5000" },
    { field: "Date", meaning: "Transaction date", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Allocations", meaning: "Invoices to apply retainer against", required: false, rules: "Required for Apply. Each allocation cannot exceed invoice balance.", example: "Invoice #101: Rs 3000" },
    { field: "Receipt number", meaning: "External reference", required: false, rules: "Max 50 chars", example: "RET-001" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Max 2000 chars", example: "Advance for next month" },
  ],
  howItWorks: [
    "Search by customer or reference. Filter by date range.",
    "The summary shows credited, debited and net retainer effect.",
    "Choose Receive retainer to add advance money from a customer.",
    "Choose Apply retainer to allocate existing retainer balance to open invoices.",
    "Choose Refund retainer to return unused balance to the customer.",
    "For Apply: select invoices and enter amounts. Total applied cannot exceed available balance.",
    "For Refund: enter the refund amount (cannot exceed available balance).",
    "Deleting a transaction reverses it — blocked if the retainer has been used.",
  ],
  businessRules:
    `Balance flow:
• Receive: available balance increases.
• Apply: available balance decreases, invoice balances decrease.
• Refund: available balance decreases.

Constraints:
• Apply requires at least one invoice allocation.
• Apply and Refund amounts cannot exceed the customer's available retainer balance.
• Allocations per invoice cannot exceed that invoice's open balance.
• Cannot delete a transaction if its retainer has already been applied or refunded (error: "credit_used").`,
  workflow: `flowchart TD
    A[Receive retainer] --> B[Balance increases]
    B --> C{Apply?}
    C -->|Yes| D[Apply to invoices]
    D --> E[Balance & invoice balances decrease]
    C -->|Refund| F[Refund to customer]
    F --> G[Balance decreases]`,
  commonErrors: [
    { error: "Exceeds available retainer", meaning: "Apply or Refund amount is more than the customer's current retainer balance", fix: "Reduce the amount or receive more retainer first" },
    { error: "Apply an amount to at least one invoice", meaning: "Apply type selected but no invoices allocated", fix: "Select invoices and enter amounts" },
    { error: "This retainer has already been used", meaning: "Cannot delete — the retainer was applied to invoices", fix: "Reverse the application first" },
  ],
  relatedScreens: [
    { href: "/payments", label: "Payments", why: "Unused payment amounts can become retainer balance" },
    { href: "/invoices", label: "Invoices", why: "Retainers are applied to open invoices" },
    { href: "/accounts", label: "Accounts", why: "Retainer balance shown in account statement" },
  ],
};

export default help;
