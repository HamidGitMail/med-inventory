import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import { SESSION_COOKIE, verifySessionToken, type SessionPayload } from "@/lib/session-token";

/** Reads the signed session cookie only. Use requireSession() for pages and actions. */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
});
