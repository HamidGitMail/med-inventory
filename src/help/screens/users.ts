import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "users",
  title: "Users",
  purpose: "Create user accounts and assign them to shops with roles. Super admins manage users across all shops; shop admins manage users within their shop.",
  permissions: "Requires USERS read to view, write to create/edit, delete to remove. Super admin access for cross-shop management.",
  fields: [
    { field: "Login name", meaning: "Username for sign-in", required: true, rules: "Must be unique within the shop", example: "hamid" },
    { field: "Display name", meaning: "Name shown in the app", required: true, rules: "Appears in audit log and UI", example: "Hamid Khan" },
    { field: "Password", meaning: "Sign-in password", required: true, rules: "Required for new users. Leave blank when editing to keep current password. Min 6 chars.", example: "••••••••" },
    { field: "Shop", meaning: "Which shop the user belongs to", required: true, rules: "Super admins can assign multiple shop-role pairs", example: "Main Store" },
    { field: "Role", meaning: "Permission role for the shop", required: true, rules: "Must be created in Roles screen first", example: "Manager" },
    { field: "Active", meaning: "Whether the user can sign in", required: true, rules: "Toggle on/off. Inactive users are blocked from login.", example: "Active" },
  ],
  howItWorks: [
    "The table shows each user, their shop and role badges, active status and created date.",
    "Click 'Edit' to load a user into the form.",
    "Create a user with login name, display name and password.",
    "Assign the user to a shop and role.",
    "Super admins can add multiple shop-role assignments.",
    "Toggle active/inactive to enable or block sign-in.",
    "Leave password blank when editing to keep the current password.",
  ],
  businessRules:
    `Login name uniqueness: must be unique within the shop.
If the login name matches an existing user in another shop, the user is linked (not duplicated).
Password: min 6 characters, hashed with bcrypt (cost 12).
Cannot delete the last user in a shop.
Create roles on the Roles screen before assigning them here.`,
  workflow: `flowchart LR
    A[Create role] --> B[Create user]
    B --> C[Assign shop + role]
    C --> D[User can sign in]`,
  commonErrors: [
    { error: "That user is already in this shop", meaning: "Duplicate login name", fix: "Use a different login name" },
    { error: "Password is required for a new user", meaning: "No password entered for creation", fix: "Enter a password of at least 6 characters" },
    { error: "Cannot delete the last user", meaning: "Shop must have at least one user", fix: "Create another user first" },
  ],
  relatedScreens: [
    { href: "/roles", label: "Roles", why: "Create roles before assigning to users" },
    { href: "/settings", label: "Settings", why: "Users tab also accessible from Settings" },
  ],
};

export default help;
