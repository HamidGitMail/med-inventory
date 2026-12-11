export type Capability = "write" | "delete" | "manage" | "owner";

/**
 * write:  create and edit billing, payments, stock receipts and masters (every shop role)
 * delete: remove any record (owners and admins)
 * manage: shop settings, stock reconciliation, import, change ID, audit log (owners and admins)
 * owner:  user accounts, backup and restore (owners only)
 */
const granted: Record<Capability, readonly string[]> = {
  write: ["OWNER", "ADMIN", "STAFF", "SUPER_ADMIN"],
  delete: ["OWNER", "ADMIN", "SUPER_ADMIN"],
  manage: ["OWNER", "ADMIN", "SUPER_ADMIN"],
  owner: ["OWNER", "SUPER_ADMIN"],
};

export function can(role: string, capability: Capability) {
  return granted[capability].includes(role);
}
