import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { listConnectedAccounts } from "@/server/repositories/accounts";
import { beginOAuth } from "@/server/auth/oauth-state";
import { UnauthorizedError, authorize, type Authorized } from "@/server/auth/viewer";
import { appUrl } from "@/server/env";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { isPlatform } from "@/lib/platforms/meta";
import { getAdapter } from "@/server/platforms/registry";

/**
 * Starts connecting a platform account to the signed-in user's own
 * workspace: checks who is calling, the platform's app keys, stores a signed
 * state (+ PKCE verifier) cookie bound to this user and sends them to the
 * platform's consent screen. Demo viewers (the app isn't set up, or a visitor
 * trying the demo) never get that far.
 *
 * `?add=1` (and any connect while the platform already has an account in
 * this workspace) asks the platform to let the user pick a different
 * account, where it can.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  if (!isPlatform(platform)) return new Response("Not found", { status: 404 });
  const add = request.nextUrl.searchParams.get("add") === "1";

  // The state cookie has to live on the host the platform redirects back to.
  const publicOrigin = new URL(appUrl()).origin;
  if (request.nextUrl.origin !== publicOrigin) {
    const onPublicHost = new URL(`/api/connect/${platform}`, publicOrigin);
    if (add) onPublicHost.searchParams.set("add", "1");
    return NextResponse.redirect(onPublicHost);
  }

  let auth: Authorized;
  try {
    auth = await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/login?next=%2Faccounts");
    throw err;
  }
  // Demo viewers see sample accounts only; nothing can be connected.
  if (auth.demo) redirect("/accounts?error=demo");
  const { user, scope } = auth;

  const adapter = getAdapter(platform);
  if (!adapter.isConfigured()) redirect(`/accounts?error=keys&platform=${platform}`);

  let target: string;
  try {
    const chooseAccount = add || (await listConnectedAccounts(scope, platform)).length > 0;
    const { state, codeChallenge } = await beginOAuth(`connect:${platform}`, {
      pkce: adapter.usesPkce,
      returnTo: "/accounts",
      // The callback only accepts this flow from the same user.
      uid: user.userId,
    });
    target = adapter.authorizeUrl({
      state,
      redirectUri: `${appUrl()}/api/connect/${platform}/callback`,
      codeChallenge,
      chooseAccount,
    });
  } catch (err) {
    console.error(`[connect] could not start ${platform}:`, safeErrorText(err));
    target = `/accounts?${new URLSearchParams({ error: "connect", platform, message: safeErrorText(err, "Connecting couldn't start.") })}`;
  }
  redirect(target);
}
