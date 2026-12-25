import { NextResponse, type NextRequest } from "next/server";
import { completeGoogleSignIn } from "@/server/auth/google";
import { finishOAuth, safeReturnTo } from "@/server/auth/oauth-state";
import { signInWithGoogle, startUserSession } from "@/server/auth/sign-in";
import { pathAfterSignIn } from "@/server/auth/sign-in-rules";
import { flags } from "@/server/env";
import { recordAudit } from "@/server/repositories/audit";

/**
 * Finishes Google sign-in: checks the state cookie, verifies the ID token,
 * then applies the account rules (server/auth/account-linking.ts): a first
 * sign-in creates the user, a confirmed password account gets Google linked,
 * and an unconfirmed password sign-up for the same address is taken over
 * (its password and profile dropped). Then the session starts, on /welcome
 * first while there's no date of birth.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const toLogin = (error: string) => NextResponse.redirect(new URL(`/login?error=${error}`, request.url));

  if (!flags.live()) return NextResponse.redirect(new URL("/dashboard", request.url));
  if (params.get("error")) return toLogin("denied");

  const flow = await finishOAuth("signin", params.get("state"));
  const code = params.get("code");
  if (!flow || !flow.codeVerifier || !code) return toLogin("state");

  try {
    const result = await completeGoogleSignIn(code, flow.codeVerifier);
    if (!result.ok) {
      // No email in the log: this person isn't a user.
      await recordAudit("auth.signin_denied", {}, result.reason);
      return toLogin(result.reason);
    }
    const outcome = await signInWithGoogle(result.profile);
    if (!outcome.ok) {
      await recordAudit("auth.signin_denied", { userId: outcome.userId, workspaceId: outcome.workspaceId }, "disabled");
      return toLogin("disabled");
    }
    const { user } = outcome;
    await startUserSession(user);
    const who = { userId: user._id, workspaceId: user.workspaceId };
    if (outcome.tookOver) await recordAudit("auth.account_linked", who, "google took over an unconfirmed password sign-up");
    else if (outcome.linked) await recordAudit("auth.account_linked", who, "google linked to a password account");
    await recordAudit("auth.signin", who, outcome.created ? "google, new account" : "google");
    return NextResponse.redirect(new URL(pathAfterSignIn(user, safeReturnTo(flow.returnTo)), request.url));
  } catch (err) {
    console.error("[auth] Google sign-in failed", err instanceof Error ? err.message : err);
    return toLogin("failed");
  }
}
