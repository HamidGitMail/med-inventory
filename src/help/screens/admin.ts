import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "admin",
  title: "Shops (Admin)",
  purpose: "Super-admin screen to create shops, open a shop context and add other super admin logins. This is the platform-level management screen.",
  permissions: "Super admin only. Regular users cannot access this screen.",
  fields: [
    { field: "Shop name", meaning: "Business name", required: true, rules: "Unique shop identifier", example: "Hamid Medical Store" },
    { field: "City", meaning: "Shop location", required: false, rules: "Shown in the shops list", example: "Delhi" },
    { field: "Owner login", meaning: "First user for the new shop", required: true, rules: "Login name for the shop owner", example: "hamid" },
    { field: "Owner password", meaning: "Owner's sign-in password", required: true, rules: "Min 6 characters", example: "••••••••" },
    { field: "Super admin login", meaning: "New super admin username", required: true, rules: "Creates a global admin with full access", example: "admin2" },
    { field: "Super admin password", meaning: "Super admin sign-in password", required: true, rules: "Min 6 characters", example: "••••••••" },
  ],
  howItWorks: [
    "The shops table lists every shop with city, user count and actions.",
    "Click 'Open' to work inside a shop — your context switches to that shop.",
    "Click 'Edit' to modify a shop's details.",
    "Create a new shop with its first owner login using the shop form.",
    "Add a super admin using the separate form — they get full access to all shops.",
  ],
  businessRules:
    `Creating a shop also creates its first user (the owner).
Super admins have unrestricted access to all shops and all modules.
Opening a shop sets the session context — all subsequent pages show that shop's data.`,
  workflow: `flowchart LR
    A[Create shop] --> B[Owner login created]
    B --> C[Open shop]
    C --> D[Work in shop context]`,
  commonErrors: [
    { error: "Password too short", meaning: "Owner or super admin password is less than 6 characters", fix: "Enter a password of at least 6 characters" },
  ],
  relatedScreens: [
    { href: "/roles", label: "Roles", why: "Create roles for the new shop" },
    { href: "/users", label: "Users", why: "Add more users to the shop" },
    { href: "/settings", label: "Settings", why: "Configure the shop after creation" },
  ],
};

export default help;
