import { NextResponse, type NextRequest } from "next/server";
import { envValue, isLiveConfigured } from "@/server/auth/requirements";
import { REQUEST_PATH_HEADER } from "@/server/auth/return-to";
import { cookieNames, verifySession } from "@/server/auth/token";

/**
 * Optimistic gate for the app pages, run before they render. Without a valid
 * session cookie a visitor sees the interactive demo (/demo) instead of a
 * workspace page, and /login for Settings, Billing, Setup and /welcome (finishing a
 * profile); either way the page they asked for rides along as ?next=, so signing in
 * brings them back to it. For a signed-in visitor it passes the path on in a request
 * header (REQUEST_PATH_HEADER), so the app layout can send someone who hasn't
 * finished their profile to /welcome?next=<that page>.
 * Before the app is configured nobody can sign in, so every page but Setup
 * (the configuration checklist) shows the demo.
 *
 * This only reads cookies; it can't see the database. The real checks
 * (user still exists and is active, role, workspace) happen in
 * server/auth/viewer.ts, which every page, action and route calls.
 */
const SIGNED_IN_ONLY = ["/setup", "/settings", "/billing", "/welcome"];

function under(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

function redirectWithNext(request: NextRequest, to: "/demo" | "/login") {
  const url = new URL(to, request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!isLiveConfigured(process.env)) {
    return path === "/setup" || path.startsWith("/setup/") ? NextResponse.next() : redirectWithNext(request, "/demo");
  }

  // Read exactly as server/env.ts does (trimmed), or a stray space would loop every visitor through /login.
  const session = await verifySession(request.cookies.get(cookieNames().session)?.value, envValue(process.env, "AUTH_SECRET"));
  if (session) {
    const headers = new Headers(request.headers);
    headers.set(REQUEST_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  }

  return redirectWithNext(request, under(path, SIGNED_IN_ONLY) ? "/login" : "/demo");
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
    "/billing/:path*",
    "/setup/:path*",
    "/welcome/:path*",
  ],
};
