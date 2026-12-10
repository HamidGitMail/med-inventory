import { SignJWT, jwtVerify } from "jose";

import type { UserRole } from "@prisma/client";

export type SessionPayload = {
  userId: string;
  shopId: string;
  role: UserRole;
  loginName: string;
};

export const SESSION_COOKIE = "hb_session";
export const REMEMBER_COOKIE = "hb_remember";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set. Copy .env.example to .env.");
  }
  return new TextEncoder().encode(secret);
}

/** Shared by the server actions (writing) and the proxy (cheap read gate). */
export async function signSessionToken(payload: SessionPayload) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.shopId !== "string" ||
      typeof payload.loginName !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      shopId: payload.shopId,
      role: payload.role as UserRole,
      loginName: payload.loginName,
    };
  } catch {
    return null;
  }
}
