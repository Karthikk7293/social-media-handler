import { NextResponse, type NextRequest } from "next/server";
import { completeGoogleSignIn } from "@/server/auth/google";
import { finishOAuth, safeReturnTo } from "@/server/auth/oauth-state";
import { startSession } from "@/server/auth/session";
import { flags } from "@/server/env";
import { recordAudit } from "@/server/repositories/audit";
import { upsertUserOnSignIn } from "@/server/repositories/users";

/**
 * Finishes Google sign-in: checks the state cookie, verifies the ID token and
 * the access lists, creates the user and their workspace on first sign-in,
 * then starts a session.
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
    const user = await upsertUserOnSignIn(result.profile);
    if (user.status !== "active") {
      await recordAudit("auth.signin_denied", { userId: user._id, workspaceId: user.workspaceId }, "disabled");
      return toLogin("disabled");
    }
    await startSession({ userId: user._id, email: user.email, name: user.name, picture: user.picture, version: user.sessionVersion });
    await recordAudit("auth.signin", { userId: user._id, workspaceId: user.workspaceId });
    return NextResponse.redirect(new URL(safeReturnTo(flow.returnTo), request.url));
  } catch (err) {
    console.error("[auth] Google sign-in failed", err instanceof Error ? err.message : err);
    return toLogin("failed");
  }
}
