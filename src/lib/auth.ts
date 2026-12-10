import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { can, type Capability } from "@/lib/permissions";
import { getUserStatus } from "@/lib/procedures";
import { getSession } from "@/lib/session";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signSessionToken,
  type SessionPayload,
} from "@/lib/session-token";

export type { SessionPayload };
export { getSession };

export async function createSession(payload: SessionPayload) {
  const token = await signSessionToken(payload);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

const activeUser = cache((shopId: string, userId: string) => getUserStatus(shopId, userId));

/** Checks the signed cookie and the user's live status, so a disabled user is signed out at once. */
export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect("/login");

  const status = await activeUser(session.shopId, session.userId);
  if (!status || !status.is_active) redirect("/login?reason=inactive");

  return { ...session, role: status.role, loginName: status.login_name };
}

export async function requireCapability(capability: Capability): Promise<SessionPayload> {
  const session = await requireSession();
  if (!can(session.role, capability)) {
    redirect(`/dashboard?error=${encodeURIComponent("Your role does not allow that.")}`);
  }
  return session;
}

export async function requireSuperAdmin(): Promise<SessionPayload> {
  const session = await requireSession();
  if (session.role !== "SUPER_ADMIN") redirect("/dashboard");
  return session;
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
