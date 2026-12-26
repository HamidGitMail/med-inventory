import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "roles",
  title: "Roles",
  purpose: "Define per-shop roles and their module permissions (Read, Write, Delete). Roles control what users can see and do in the app.",
  permissions: "Super admin only. Roles are managed at the platform level.",
  fields: [
    { field: "Shop", meaning: "Which shop's roles to manage", required: true, rules: "Select from the shop picker", example: "Main Store" },
    { field: "Role name", meaning: "Display name for the role", required: true, rules: "Must be unique within the shop", example: "Manager" },
    { field: "Description", meaning: "What this role is for", required: false, rules: "Free text", example: "Full access except admin functions" },
    { field: "Permissions grid", meaning: "Module-level access toggles", required: true, rules: "Toggle Read, Write and Delete per module. Bit flags: Read=1, Write=2, Delete=4.", example: "INVOICES: Read + Write" },
  ],
  howItWorks: [
    "Select a shop from the picker.",
    "The roles list shows existing roles, user count and system role flag.",
    "Click a role to edit its permissions, or use 'Create a role'.",
    "Toggle Read, Write and Delete for each module in the permissions grid.",
    "Save to apply the permissions.",
    "System roles cannot be deleted.",
  ],
  businessRules:
    `Permission bits: Read=1, Write=2, Delete=4. Combined as a bitmask.
• Read: view data in the module.
• Write: create and edit records.
• Delete: remove records.

Modules: Dashboard, Items, Groups, Accounts, Invoices, Credit Notes, Bills, Dist. Credit Notes, Stock, Payments, Retainers, Credits, Expenses, Reports, Labels, Data Transfer, Settings, Users, Audit Log.

Setup order: create shops first, then roles, then assign roles to users.`,
  workflow: `flowchart TD
    A[Select shop] --> B[Create role]
    B --> C[Set permissions]
    C --> D[Assign to users]`,
  commonErrors: [
    { error: "Role name already exists", meaning: "Duplicate role name in this shop", fix: "Use a different name" },
  ],
  relatedScreens: [
    { href: "/users", label: "Users", why: "Assign roles to users" },
    { href: "/admin", label: "Shops", why: "Create shops before creating their roles" },
  ],
};

export default help;
