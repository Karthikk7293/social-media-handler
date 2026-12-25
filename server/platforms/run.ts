import "server-only";
import { getStoredAccount, markAccountError, updateAccountTokens } from "../repositories/accounts";
import type { AccountId } from "../../lib/types";
import { PlatformApiError, type PlatformAdapter, type StoredAccount } from "./adapter";
import { getAdapter } from "./registry";

/**
 * Runs `fn` with a connected account whose token is fresh. Refreshes and
 * saves tokens first when the adapter says so; marks the account as needing
 * reconnection when the platform rejects the token.
 *
 * Throws when the account isn't connected; callers pick accounts from the
 * workspace mode (server/services/workspace-mode.ts) and fall back to demo data otherwise.
 */
export async function withAccount<T>(
  accountId: AccountId,
  fn: (account: StoredAccount, adapter: PlatformAdapter) => Promise<T>,
): Promise<T> {
  let account = await getStoredAccount(accountId);
  if (!account) throw new Error("That account is no longer connected");
  const adapter = getAdapter(account.platform);
  const platform = account.platform;

  try {
    const refreshed = await adapter.refreshTokens(account);
    if (refreshed) {
      await updateAccountTokens(accountId, refreshed);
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
      await markAccountError(accountId, `Access was revoked or expired. Reconnect this ${platform} account. (${err.message})`);
    }
    throw err;
  }
}
