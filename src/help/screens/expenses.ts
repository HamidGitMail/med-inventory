import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "expenses",
  title: "Expenses",
  purpose:
    "Define reusable expense categories (codes) and log individual expense entries against them. Expense totals feed into the dashboard, day-close cash calculations and profit & loss reports.",
  permissions: "Requires EXPENSES read to view, write to create/edit, delete to remove.",
  fields: [
    { field: "Expense code name", meaning: "Category name", required: true, rules: "Must be unique within the shop. Max length applies.", example: "Rent" },
    { field: "Default rate", meaning: "Default amount for this category", required: false, rules: "Pre-fills the log form when selected. 0 means no default.", example: "15000" },
    { field: "Description (code)", meaning: "Notes about the category", required: false, rules: "Free text", example: "Monthly shop rent" },
    { field: "Expense log: Code", meaning: "Which expense category", required: true, rules: "Must be an existing expense code", example: "Rent" },
    { field: "Expense log: Date", meaning: "Date of the expense", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Expense log: Method", meaning: "Payment method", required: false, rules: "CASH (default), or Bank/UPI etc. Prefixed to description.", example: "CASH" },
    { field: "Expense log: Rate", meaning: "Per-unit cost", required: true, rules: "Positive number", example: "15000" },
    { field: "Expense log: Qty", meaning: "Quantity", required: false, rules: "Default 1. Final amount = rate × qty + markup − discount.", example: "1" },
    { field: "Expense log: Markup", meaning: "Additional charge", required: false, rules: "Added to base amount", example: "0" },
    { field: "Expense log: Discount", meaning: "Deduction from amount", required: false, rules: "Subtracted from base amount", example: "0" },
    { field: "Description (log)", meaning: "Notes for this entry", required: false, rules: "Method is auto-prepended as [METHOD] if not CASH", example: "December rent payment" },
  ],
  howItWorks: [
    "Switch between Expense logs and Expense codes using the tabs.",
    "In Expense codes: create categories with a name, default rate and description.",
    "In Expense logs: select a code, date, method and amount, then save.",
    "Selecting a code pre-fills the rate from the code's default (if set and amount is empty).",
    "The header shows the total of listed expense logs.",
    "Expense totals appear on the dashboard and in profit & loss reports.",
  ],
  businessRules:
    `Expense code uniqueness:
• Code names must be unique within the shop. Duplicates are rejected.
• Cannot delete a code that has expense logs referencing it (error: "in_use").

Log calculation:
• Amount = rate × qty + markup − discount.
• Method is prepended to the description as [METHOD] unless it is CASH.

Impact:
• Expense logs contribute to the day-close system cash calculation.
• They appear in profit & loss reports under expenses.
• The dashboard shows the current expense total.`,
  workflow: `flowchart TD
    A[Create expense code] --> B[Code available in log form]
    B --> C[Log an expense]
    C --> D[Dashboard total updated]
    C --> E[Day close cash affected]
    C --> F[P&L report includes expense]`,
  commonErrors: [
    { error: "That expense already exists", meaning: "Duplicate code name", fix: "Use a different name" },
    { error: "This expense is used in logs", meaning: "Cannot delete a code with log entries", fix: "Delete the logs first, then delete the code" },
    { error: "Select a valid expense", meaning: "The selected code was deleted", fix: "Refresh and select an existing code" },
  ],
  relatedScreens: [
    { href: "/day-close", label: "Day Close", why: "Expenses affect the system cash calculation" },
    { href: "/reports", label: "Reports", why: "Expenses appear in profit & loss" },
    { href: "/dashboard", label: "Dashboard", why: "Expense total shown on dashboard" },
  ],
};

export default help;
