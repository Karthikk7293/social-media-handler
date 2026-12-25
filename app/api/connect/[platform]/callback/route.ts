import { redirect } from "next/navigation";
import { after, type NextRequest } from "next/server";
import { saveConnectedAccount } from "@/server/repositories/accounts";
import { syncAccountMetrics } from "@/server/services/analytics-sync";
import { finishOAuth } from "@/server/auth/oauth-state";
import { UnauthorizedError, authorize } from "@/server/auth/session";
import { appUrl, config, flags } from "@/server/env";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { PLATFORM_INFO, isPlatform } from "@/lib/platforms/meta";
import { getAdapter } from "@/server/platforms/registry";
import type { AccountId } from "@/lib/types";

/**
 * Finishes connecting: verifies the state cookie, trades the code for
 * tokens, saves every account the platform returned (tokens encrypted;
 * reconnecting an account updates it) and starts a best-effort first sync of
 * each after the response. Errors go back to /accounts with a short message
 * that never includes tokens.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  if (!isPlatform(platform)) return new Response("Not found", { status: 404 });

  const search = request.nextUrl.searchParams;
  const back = (query: Record<string, string>) => `/accounts?${new URLSearchParams(query)}`;
  const name = PLATFORM_INFO[platform].name;

  let demo: boolean;
  try {
    ({ demo } = await authorize());
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/login?next=%2Faccounts");
    throw err;
  }
  if (demo || !flags.storage()) redirect(back({ error: "demo" }));

  // Checked before anything else in the query is trusted, provider error text included.
  const flow = await finishOAuth(`connect:${platform}`, search.get("state"));
  if (!flow) redirect(back({ error: "state", platform }));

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
    for (const result of results) saved.push(await saveConnectedAccount(platform, result));
  } catch (err) {
    failure = safeErrorText(err, `${name} couldn't be connected.`);
    console.error(`[connect] ${platform} failed:`, failure);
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
          await syncAccountMetrics(accountId);
        } catch (err) {
          console.error(`[connect] first sync of a ${platform} account failed:`, safeErrorText(err));
        }
      }
    });
  }

  redirect(back({ connected: platform, count: String(saved.length) }));
}
