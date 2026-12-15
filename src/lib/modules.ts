import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

export const ACCESS = { READ: 1, WRITE: 2, DELETE: 4 } as const;
export type AccessBit = (typeof ACCESS)[keyof typeof ACCESS];

export const MODULE = {
  DASHBOARD: "DASHBOARD",
  ITEMS: "ITEMS",
  GROUPS: "GROUPS",
  ACCOUNTS: "ACCOUNTS",
  INVOICES: "INVOICES",
  CREDIT_NOTES: "CREDIT_NOTES",
  BILLS: "BILLS",
  DIST_CREDIT_NOTES: "DIST_CREDIT_NOTES",
  STOCK: "STOCK",
  PAYMENTS: "PAYMENTS",
  RETAINERS: "RETAINERS",
  CREDITS: "CREDITS",
  EXPENSES: "EXPENSES",
  REPORTS: "REPORTS",
  LABELS: "LABELS",
  DATA_TRANSFER: "DATA_TRANSFER",
  SETTINGS: "SETTINGS",
  USERS: "USERS",
  AUDIT_LOG: "AUDIT_LOG",
  ROLES: "ROLES",
} as const;

export type ModuleName = (typeof MODULE)[keyof typeof MODULE];

type AccessRow = { module_name: string; access: number };

export const getModuleAccess = cache(async (roleId: string): Promise<Map<string, number>> => {
  const rows = await prisma.$queryRaw<AccessRow[]>(
    Prisma.sql`SELECT * FROM hb_role_module_access(${roleId}::text)`
  );
  return new Map(rows.map((r) => [r.module_name, r.access]));
});

export function hasAccess(moduleAccess: Map<string, number>, module: string, bit: AccessBit): boolean {
  return ((moduleAccess.get(module) ?? 0) & bit) === bit;
}

export async function canAccess(roleId: string, module: string, bit: AccessBit): Promise<boolean> {
  const access = await getModuleAccess(roleId);
  return hasAccess(access, module, bit);
}
