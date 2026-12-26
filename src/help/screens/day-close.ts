import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "day-close",
  title: "Day Close",
  purpose:
    "Compare the physical cash in the drawer with the system's calculated cash for a chosen day. Record the counted amount, see the variance, and leave a note explaining any difference.",
  permissions: "Requires EXPENSES read to view day-close data, write to save a closure.",
  fields: [
    { field: "Date", meaning: "The day to close", required: true, rules: "Defaults to today. Use the date picker and click View.", example: "2026-12-22" },
    { field: "Cash received", meaning: "Cash payments received that day", required: false, rules: "Calculated from customer payments with cash method", example: "Rs 12,000" },
    { field: "Cash paid", meaning: "Cash payments made to distributors that day", required: false, rules: "Calculated from distributor payments with cash method", example: "Rs 5,000" },
    { field: "Expenses", meaning: "Cash expenses logged that day", required: false, rules: "Sum of expense logs for the date", example: "Rs 1,500" },
    { field: "System cash", meaning: "Cash received − cash paid − expenses", required: false, rules: "Calculated by the system. This is the expected cash.", example: "Rs 5,500" },
    { field: "Counted cash", meaning: "Physical cash in the drawer", required: true, rules: "Enter the actual counted amount", example: "Rs 5,400" },
    { field: "Note", meaning: "Explanation for any variance", required: false, rules: "Free text. Good practice when variance ≠ 0.", example: "Rs 100 short — rounding on change" },
  ],
  howItWorks: [
    "Pick a date and click View to load the day's summary.",
    "Review cash received, cash paid and expenses.",
    "The system calculates expected cash (received − paid − expenses).",
    "Enter the physical cash count in the drawer.",
    "Click 'Close day' (new) or 'Update closing' (existing) to save.",
    "The variance (counted − system) is stored for audit.",
  ],
  businessRules:
    `System cash = Cash received (customer payments) − Cash paid (distributor payments) − Expenses.
Only cash-method transactions are included.
Variance = Counted cash − System cash.
Positive variance means more cash than expected; negative means a shortage.
Log payments and expenses before closing so the system figure is complete.`,
  workflow: `flowchart TD
    A[Select date] --> B[View summary]
    B --> C[Enter counted cash]
    C --> D[Save closure]
    D --> E[Variance recorded]`,
  commonErrors: [
    { error: "No data for this date", meaning: "No payments or expenses recorded for the selected day", fix: "Check the date, or record transactions first" },
  ],
  relatedScreens: [
    { href: "/payments", label: "Payments", why: "Cash payments feed into system cash" },
    { href: "/expenses", label: "Expenses", why: "Cash expenses reduce system cash" },
    { href: "/reports", label: "Reports", why: "Day-close data appears in day book reports" },
  ],
};

export default help;
