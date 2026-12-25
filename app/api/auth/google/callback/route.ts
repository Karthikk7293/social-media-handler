import { NextResponse, type NextRequest } from "next/server";
import { completeGoogleSignIn } from "@/server/auth/google";
import { finishOAuth, safeReturnTo } from "@/server/auth/oauth-state";
import { startSession } from "@/server/auth/session";
import { flags } from "@/server/env";

/** Finishes Google sign-in: checks state, verifies the ID token, checks the allow-list, starts a session. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const toLogin = (error: string) => NextResponse.redirect(new URL(`/login?error=${error}`, request.url));

  if (!flags.auth()) return NextResponse.redirect(new URL("/dashboard", request.url));
  if (params.get("error")) return toLogin("denied");

  const flow = await finishOAuth("signin", params.get("state"));
  const code = params.get("code");
  if (!flow || !flow.codeVerifier || !code) return toLogin("state");

  try {
    const result = await completeGoogleSignIn(code, flow.codeVerifier);
    if (!result.ok) return toLogin(result.reason);
    await startSession(result.user);
    return NextResponse.redirect(new URL(safeReturnTo(flow.returnTo), request.url));
  } catch (err) {
    console.error("[auth] Google sign-in failed", err instanceof Error ? err.message : err);
    return toLogin("failed");
  }
}
