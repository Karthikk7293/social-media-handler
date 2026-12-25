import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/auth/token";

/**
 * Optimistic auth gate for the app pages: when Google sign-in is configured,
 * a visitor without a valid session cookie is sent to /login before the page
 * renders. Pages, actions and route handlers still check the session
 * themselves (server/auth/session.ts); this only saves a render.
 */
function authConfigured(): boolean {
  const e = process.env;
  return Boolean(e.AUTH_SECRET && e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET && e.ALLOWED_EMAILS?.trim());
}

export async function proxy(request: NextRequest) {
  if (!authConfigured()) return NextResponse.next();
  const user = await verifySession(request.cookies.get(SESSION_COOKIE)?.value, process.env.AUTH_SECRET as string);
  if (user) return NextResponse.next();

  const login = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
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
    "/signups/:path*",
  ],
};
