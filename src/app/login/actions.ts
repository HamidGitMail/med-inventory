"use server";

import bcrypt from"bcryptjs";
import { cookies } from"next/headers";
import { redirect } from"next/navigation";
import { z } from"zod";

import { createSession } from"@/lib/auth";
import {
 loginLookup,
 loginThrottle,
 listUserShops,
 recordLoginFailure,
 recordLoginSuccess,
} from"@/lib/procedures";
import { REMEMBER_COOKIE, signSessionToken, SESSION_MAX_AGE } from"@/lib/session-token";

export type LoginState = {
 error?: string;
};

const loginSchema = z.object({
 loginName: z.string().trim().min(1,"Enter your login name."),
 password: z.string().min(1,"Enter your password."),
});

const LOCK_MINUTES = 15;
const REMEMBER_SECONDS = 60 * 60 * 24 * 30;

export async function login(
 _prev: LoginState,
 formData: FormData
): Promise<LoginState> {
 const parsed = loginSchema.safeParse({
 loginName: String(formData.get("loginName") ??""),
 password: String(formData.get("password") ??""),
 });

 if (!parsed.success) {
 return { error:"Enter your login name and password." };
 }

 const { loginName, password } = parsed.data;

 const throttle = await loginThrottle(loginName);
 if (throttle?.locked_until && new Date(throttle.locked_until) > new Date()) {
 return { error: lockedMessage(new Date(throttle.locked_until)) };
 }

 const user = await loginLookup(loginName);
 const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;

 if (!user || !user.is_active || !passwordOk) {
 if (user) {
 const outcome = await recordLoginFailure(loginName);
 if (outcome.locked) {
 return { error: lockedMessage(new Date(Date.now() + LOCK_MINUTES * 60_000)) };
 }
 }
 return { error:"Invalid login name or password." };
 }

 await recordLoginSuccess(user.user_id);
 await rememberLoginName(formData, loginName);

 // Super admins are global users: no shop assignment is needed or used.
 if (user.is_super_admin) {
 await createSession({
 userId: user.user_id,
 shopId: "",
 roleId: "",
 loginName: user.login_name,
 isSuperAdmin: true,
 });
 redirect("/admin");
 }

 const shops = await listUserShops(user.user_id);

 if (shops.length === 0) {
 return { error:"You are not assigned to any shop. Contact your admin." };
 }

 if (shops.length === 1) {
 await createSession({
 userId: user.user_id,
 shopId: shops[0].shop_id,
 roleId: shops[0].role_id,
 loginName: user.login_name,
 isSuperAdmin: user.is_super_admin,
 });
 redirect("/dashboard");
 }

 // Multiple shops — stash a temporary pre-auth token and redirect to shop picker
 const preToken = await signSessionToken({
 userId: user.user_id,
 shopId: "",
 roleId: "",
 loginName: user.login_name,
 isSuperAdmin: user.is_super_admin,
 });
 const store = await cookies();
 store.set("hb_pre_session", preToken, {
 httpOnly: true,
 sameSite:"lax",
 secure: process.env.NODE_ENV ==="production",
 path:"/",
 maxAge: 300,
 });
 redirect("/shop-picker");
}

function lockedMessage(until: Date) {
 const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
 return `Too many failed sign-ins. Try again in ${minutes} minute${minutes === 1 ?"" :"s"}.`;
}

async function rememberLoginName(formData: FormData, loginName: string) {
 const store = await cookies();
 if (formData.get("remember") ==="on") {
 store.set(REMEMBER_COOKIE, loginName, {
 httpOnly: true,
 sameSite:"lax",
 secure: process.env.NODE_ENV ==="production",
 path:"/",
 maxAge: REMEMBER_SECONDS,
 });
 } else {
 store.delete(REMEMBER_COOKIE);
 }
}
