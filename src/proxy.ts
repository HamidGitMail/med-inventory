import { NextResponse, type NextRequest } from"next/server";

import { SESSION_COOKIE, verifySessionToken } from"@/lib/session-token";

/**
 * Optimistic gate only: it verifies the session cookie's signature so signed-out
 * visitors get a real redirect instead of rendering an error shell. Pages and
 * server actions still call requireSession() and always scope queries by shopId.
 */
export async function proxy(request: NextRequest) {
 const { pathname } = request.nextUrl;
 const token = request.cookies.get(SESSION_COOKIE)?.value;
 const session = token ? await verifySessionToken(token) : null;

 if (session && pathname ==="/login" && !request.nextUrl.searchParams.has("reason")) {
 return NextResponse.redirect(new URL(session.isSuperAdmin ?"/admin" :"/dashboard", request.url));
 }

 const isPublic = pathname === "/" || pathname === "/login" || pathname.startsWith("/subscribe") || pathname.startsWith("/features") || pathname.startsWith("/why-medstock") || pathname.startsWith("/api/");
 if (!session && !isPublic) {
 return NextResponse.redirect(new URL("/login", request.url));
 }

 return NextResponse.next();
}

export const config = {
 matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
