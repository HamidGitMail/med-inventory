"use server";

import { cookies } from"next/headers";
import { redirect } from"next/navigation";

import { createSession } from"@/lib/auth";
import { listUserShops } from"@/lib/procedures";
import { verifySessionToken } from"@/lib/session-token";

export async function selectShop(shopId: string) {
 const store = await cookies();
 const preToken = store.get("hb_pre_session")?.value;
 if (!preToken) redirect("/login");

 const payload = await verifySessionToken(preToken);
 if (!payload) redirect("/login");

 const shops = await listUserShops(payload.userId);
 const chosen = shops.find((s) => s.shop_id === shopId);
 if (!chosen) redirect("/login");

 store.delete("hb_pre_session");

 await createSession({
 userId: payload.userId,
 shopId: chosen.shop_id,
 roleId: chosen.role_id,
 loginName: payload.loginName,
 isSuperAdmin: payload.isSuperAdmin,
 });

 redirect("/dashboard");
}
