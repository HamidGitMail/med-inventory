import type { ScreenHelp } from "./types";

const loaders: Record<string, () => Promise<{ default: ScreenHelp }>> = {
  "/dashboard": () => import("./screens/dashboard"),
  "/items": () => import("./screens/items"),
  "/groups": () => import("./screens/groups"),
  "/accounts": () => import("./screens/accounts"),
  "/invoices": () => import("./screens/invoices"),
  "/credit-notes": () => import("./screens/credit-notes"),
  "/bills": () => import("./screens/bills"),
  "/distributor-credit-notes": () => import("./screens/distributor-credit-notes"),
  "/stock": () => import("./screens/stock"),
  "/payments": () => import("./screens/payments"),
  "/retainers": () => import("./screens/retainers"),
  "/credits": () => import("./screens/credits"),
  "/expenses": () => import("./screens/expenses"),
  "/day-close": () => import("./screens/day-close"),
  "/reports": () => import("./screens/reports"),
  "/labels": () => import("./screens/labels"),
  "/data-transfer": () => import("./screens/data-transfer"),
  "/users": () => import("./screens/users"),
  "/roles": () => import("./screens/roles"),
  "/settings": () => import("./screens/settings"),
  "/admin": () => import("./screens/admin"),
  "/account": () => import("./screens/account"),
  "/search": () => import("./screens/search"),
};

const cache = new Map<string, ScreenHelp>();

export async function loadScreenHelp(pathname: string): Promise<ScreenHelp | null> {
  const root = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  const key = loaders[root] ? root : null;
  if (!key) return null;
  if (cache.has(key)) return cache.get(key)!;
  const mod = await loaders[key]();
  cache.set(key, mod.default);
  return mod.default;
}

export function allScreenSlugs(): string[] {
  return Object.keys(loaders);
}
