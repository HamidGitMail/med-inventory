"use server";

import { cookies } from"next/headers";
import { redirect } from"next/navigation";

import { createSession } from"@/lib/auth";
import { getSession } from"@/lib/session";
import { listUserShops } from"@/lib/procedures";
import { verifySessionToken } from"@/lib/session-token";

export async function selectShop(shopId: string) {
 // Try active session first, then pre-auth token
 const activeSession = await getSession();
 const store = await cookies();
 const preToken = store.get("hb_pre_session")?.value;

 let userId: string | null = null;
 let loginName = "";
 let isSuperAdmin = false;

 if (activeSession) {
 userId = activeSession.userId;
 loginName = activeSession.loginName;
 isSuperAdmin = activeSession.isSuperAdmin;
 } else if (preToken) {
 const payload = await verifySessionToken(preToken);
 if (payload) {
 userId = payload.userId;
 loginName = payload.loginName;
 isSuperAdmin = payload.isSuperAdmin;
 }
 }

 if (!userId) redirect("/login");

 const shops = await listUserShops(userId);
 const chosen = shops.find((s) => s.shop_id === shopId);
 if (!chosen) redirect("/login");

 if (preToken) store.delete("hb_pre_session");

 await createSession({
 userId,
 shopId: chosen.shop_id,
 roleId: chosen.role_id,
 loginName,
 isSuperAdmin,
 });

 redirect("/dashboard");
}
