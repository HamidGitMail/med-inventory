import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "account",
  title: "My Account",
  purpose: "View your signed-in identity and change your password.",
  permissions: "Available to all logged-in users.",
  fields: [
    { field: "Login name", meaning: "Your username", required: false, rules: "Read-only on this screen", example: "hamid" },
    { field: "Role", meaning: "Your assigned role", required: false, rules: "Read-only. Set by an admin.", example: "Manager" },
    { field: "Current password", meaning: "Your existing password", required: true, rules: "Must match your current password", example: "••••••••" },
    { field: "New password", meaning: "Password to change to", required: true, rules: "At least 8 characters", example: "••••••••" },
    { field: "Confirm password", meaning: "Re-enter new password", required: true, rules: "Must match the new password exactly", example: "••••••••" },
  ],
  howItWorks: [
    "The profile card shows your login name and role.",
    "To change your password: enter your current password, then the new password twice.",
    "The change affects only your own login.",
  ],
  businessRules:
    `Password change requires current password verification.
New password must be at least 8 characters.
Only your own password can be changed here — admin changes other users' passwords in Settings > Users.`,
  workflow: `flowchart TD
    A[View profile] --> B[Enter current password]
    B --> C[Enter new password]
    C --> D[Confirm and save]`,
  commonErrors: [
    { error: "Current password is incorrect", meaning: "The password you entered doesn't match", fix: "Enter your correct current password" },
    { error: "Passwords do not match", meaning: "New and confirm password differ", fix: "Enter the same new password in both fields" },
  ],
  relatedScreens: [
    { href: "/settings", label: "Settings", why: "Admins change other users' passwords here" },
  ],
};

export default help;
