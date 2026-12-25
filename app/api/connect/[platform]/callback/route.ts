import { redirect } from "next/navigation";
import { after, type NextRequest } from "next/server";
import { saveConnectedAccount } from "@/server/repositories/accounts";
import { recordAudit } from "@/server/repositories/audit";
import { syncAccountMetrics } from "@/server/services/analytics-sync";
import { finishOAuth } from "@/server/auth/oauth-state";
import { authorize, type Authorized, ProfileIncompleteError, UnauthorizedError } from "@/server/auth/viewer";
import { appUrl, config } from "@/server/env";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { PLATFORM_INFO, isPlatform } from "@/lib/platforms/meta";
import { getAdapter } from "@/server/platforms/registry";
import type { AccountId } from "@/lib/types";

/**
 * Finishes connecting: checks who is calling, verifies the state cookie and
 * that the same user started this flow, trades the code for tokens, saves
 * every account the platform returned into that user's workspace (tokens
 * encrypted; reconnecting an account updates it) and starts a best-effort
 * first sync of each after the response. Errors go back to /accounts with a
 * short message that never includes tokens or the provider's raw response.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  if (!isPlatform(platform)) return new Response("Not found", { status: 404 });

  const search = request.nextUrl.searchParams;
  const back = (query: Record<string, string>) => `/accounts?${new URLSearchParams(query)}`;
  const name = PLATFORM_INFO[platform].name;

  let auth: Authorized;
  try {
    auth = await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/login?next=%2Faccounts");
    if (err instanceof ProfileIncompleteError) redirect("/welcome?next=%2Faccounts");
    throw err;
  }
  const { user, scope } = auth;

  // Checked before anything else in the query is trusted, provider error text included.
  // The flow must also have been started by this user: a callback link sent to
  // someone else can't attach an account to their workspace.
  const flow = await finishOAuth(`connect:${platform}`, search.get("state"));
  if (!flow || flow.uid !== user.userId) redirect(back({ error: "state", platform }));

  const providerError = search.get("error");
  if (providerError) {
    if (providerError === "access_denied" || search.get("error_reason") === "user_denied") {
      redirect(back({ error: "denied", platform }));
    }
    const detail = safeErrorText(search.get("error_description") || providerError, `${name} refused the request.`);
    redirect(back({ error: "connect", platform, message: detail }));
  }

  const code = search.get("code");
  if (!code) redirect(back({ error: "connect", platform, message: "No authorization code came back. Please try again." }));

  const adapter = getAdapter(platform);
  if (!adapter.isConfigured()) redirect(back({ error: "keys", platform }));
  if (adapter.usesPkce && !flow.codeVerifier) redirect(back({ error: "state", platform }));

  const saved: AccountId[] = [];
  let failure: string | null = null;
  try {
    const results = await adapter.exchangeCode({
      code,
      redirectUri: `${appUrl()}/api/connect/${platform}/callback`,
      codeVerifier: flow.codeVerifier,
    });
    if (results.length === 0) throw new Error(`There was no ${name} account to connect.`);
    for (const result of results) saved.push(await saveConnectedAccount(scope, platform, result));
  } catch (err) {
    failure = safeErrorText(err, `${name} couldn't be connected.`);
    console.error(`[connect] ${platform} failed:`, failure);
  }

  // One entry per saved account, even when a later one failed. The platform only: no handles or tokens.
  for (let i = 0; i < saved.length; i++) {
    await recordAudit("account.connect", { userId: user.userId, workspaceId: scope.workspaceId }, platform);
  }

  if (failure) {
    const query: Record<string, string> = { error: "connect", platform, message: failure };
    // Facebook can return several Pages; say how many made it before the failure.
    if (saved.length > 0) query.count = String(saved.length);
    redirect(back(query));
  }

  // X reads are paid, so there's nothing to sync until the owner turns them on.
  if (platform !== "x" || config().xEnableReads) {
    after(async () => {
      for (const accountId of saved) {
        try {
          await syncAccountMetrics(scope, accountId);
        } catch (err) {
          console.error(`[connect] first sync of a ${platform} account failed:`, safeErrorText(err));
        }
      }
    });
  }

  redirect(back({ connected: platform, count: String(saved.length) }));
}
