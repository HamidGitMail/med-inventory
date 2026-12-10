export type Capability = "write" | "delete" | "manage" | "owner";

/**
 * write:  create and edit billing, payments, stock receipts and masters (every shop role)
 * delete: remove any record (owners and admins)
 * manage: shop settings, stock reconciliation, import, change ID, audit log (owners and admins)
 * owner:  user accounts, backup and restore (owners only)
 */
const granted: Record<Capability, readonly string[]> = {
  write: ["OWNER", "ADMIN", "STAFF"],
  delete: ["OWNER", "ADMIN"],
  manage: ["OWNER", "ADMIN"],
  owner: ["OWNER"],
};

export function can(role: string, capability: Capability) {
  return granted[capability].includes(role);
}
