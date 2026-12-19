import"server-only";

import { cache } from"react";
import { cookies } from"next/headers";
import { redirect } from"next/navigation";

import { type AccessBit, canAccess, getModuleAccess, type ModuleName } from"@/lib/modules";
import { getShop, getUserGlobalStatus, getUserStatus } from"@/lib/procedures";
import { getSession } from"@/lib/session";
import {
 SESSION_COOKIE,
 SESSION_MAX_AGE,
 signSessionToken,
 type SessionPayload,
} from"@/lib/session-token";

export type { SessionPayload };
export { getSession };

export async function createSession(payload: SessionPayload) {
 const token = await signSessionToken(payload);
 const store = await cookies();
 store.set(SESSION_COOKIE, token, {
 httpOnly: true,
 sameSite:"lax",
 secure: process.env.NODE_ENV ==="production",
 path:"/",
 maxAge: SESSION_MAX_AGE,
 });
}

const activeUser = cache((shopId: string, userId: string) => getUserStatus(shopId, userId));
const activeGlobalUser = cache((userId: string) => getUserGlobalStatus(userId));
const activeShop = cache((shopId: string) => getShop(shopId));

export async function requireSession(): Promise<SessionPayload> {
 const session = await getSession();
 if (!session) redirect("/login");

 const status = session.isSuperAdmin
 ? await activeGlobalUser(session.userId)
 : await activeUser(session.shopId, session.userId);
 if (!status || !status.is_active) redirect("/login?reason=inactive");

 return {
 ...session,
 roleId: "role_id" in status ? String(status.role_id) :"",
 loginName: status.login_name,
 isSuperAdmin: status.is_super_admin,
 };
}

/** Tenant-scoped pages and actions must run with a real, existing shop. */
export async function requireShopSession(): Promise<SessionPayload> {
 const session = await requireSession();
 if (!session.shopId || !await activeShop(session.shopId)) {
  redirect(
   session.isSuperAdmin
   ?"/admin?error=Open%20a%20shop%20before%20working%20with%20shop%20data."
   :"/login?reason=shop_missing"
  );
 }
 return session;
}

export async function requireAccess(module: ModuleName, bit: AccessBit): Promise<SessionPayload> {
 const session = await requireSession();
 if (session.isSuperAdmin) return session;
 if (!await canAccess(session.roleId, module, bit)) {
 redirect(`/dashboard?error=${encodeURIComponent("You do not have access to that.")}`);
 }
 return session;
}

export async function requireSuperAdmin(): Promise<SessionPayload> {
 const session = await requireSession();
 if (!session.isSuperAdmin) redirect("/dashboard");
 return session;
}

export { getModuleAccess } from"@/lib/modules";

export async function destroySession() {
 const store = await cookies();
 store.delete(SESSION_COOKIE);
}
