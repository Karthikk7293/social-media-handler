import "server-only";
import { getStoredAccount, markAccountError, updateAccountTokens } from "../accounts";
import type { Platform } from "../types";
import { PlatformApiError, type PlatformAdapter, type StoredAccount } from "./adapter";
import { getAdapter } from "./registry";

/**
 * Runs `fn` with a connected account whose token is fresh. Refreshes and
 * saves tokens first when the adapter says so; marks the account as needing
 * reconnection when the platform rejects the token.
 *
 * Throws when the platform isn't connected; callers check the workspace mode
 * (lib/mode.ts) before calling, and fall back to demo data otherwise.
 */
export async function withAccount<T>(
  platform: Platform,
  fn: (account: StoredAccount, adapter: PlatformAdapter) => Promise<T>,
): Promise<T> {
  const adapter = getAdapter(platform);
  let account = await getStoredAccount(platform);
  if (!account) throw new Error(`${platform} is not connected`);

  try {
    const refreshed = await adapter.refreshTokens(account);
    if (refreshed) {
      await updateAccountTokens(platform, refreshed);
      account = {
        ...account,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken === undefined ? account.refreshToken : refreshed.refreshToken,
        tokenExpiresAt: refreshed.expiresAt === undefined ? account.tokenExpiresAt : refreshed.expiresAt,
      };
    }
    return await fn(account, adapter);
  } catch (err) {
    if (err instanceof PlatformApiError && err.authError) {
      await markAccountError(platform, `Access was revoked or expired. Reconnect ${platform}. (${err.message})`);
    }
    throw err;
  }
}
