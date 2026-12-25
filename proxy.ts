import { NextResponse, type NextRequest } from "next/server";
import { envValue, isLiveConfigured } from "@/server/auth/requirements";
import { cookieNames, verifySession } from "@/server/auth/token";

/**
 * Optimistic gate for the app pages, run before they render. When the app
 * is live, a visitor needs a valid session cookie or the "Try the demo"
 * cookie, otherwise they go to /login. Setup and Sign-ups need a session.
 *
 * This only reads cookies; it can't see the database. The real checks
 * (user still exists and is allowed, role, workspace) happen in
 * server/auth/viewer.ts, which every page, action and route calls.
 */
const SIGNED_IN_ONLY = ["/setup", "/signups", "/settings"];

export async function proxy(request: NextRequest) {
  if (!isLiveConfigured(process.env)) return NextResponse.next();

  const names = cookieNames();
  // Read exactly as server/env.ts does (trimmed), or a stray space would loop every visitor through /login.
  const session = await verifySession(request.cookies.get(names.session)?.value, envValue(process.env, "AUTH_SECRET"));
  if (session) return NextResponse.next();

  const path = request.nextUrl.pathname;
  const demo = request.cookies.get(names.demo)?.value === "1";
  if (demo && !SIGNED_IN_ONLY.some((p) => path === p || path.startsWith(`${p}/`))) return NextResponse.next();

  const login = new URL("/login", request.url);
  const next = path + request.nextUrl.search;
  if (next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/analytics/:path*",
    "/reports/:path*",
    "/compose/:path*",
    "/calendar/:path*",
    "/posts/:path*",
    "/inbox/:path*",
    "/accounts/:path*",
    "/settings/:path*",
    "/setup/:path*",
    "/signups/:path*",
  ],
};
