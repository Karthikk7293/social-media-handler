/**
 * Helpers for a post's target accounts (AccountId = `${platform}:${externalId}`).
 * Pure: safe for client components and tests.
 */
import type { AccountId, ConnectedAccountView, Platform, PlatformResult, Post } from "../types.ts";
import { isPlatform, PLATFORMS } from "../platforms/meta.ts";

/** The platform an AccountId belongs to, or null if it isn't one. */
export function platformOfAccountId(accountId: AccountId): Platform | null {
  const prefix = accountId.slice(0, accountId.indexOf(":"));
  return isPlatform(prefix) ? prefix : null;
}

/** Platforms of the given accounts, in the standard order, without duplicates. */
export function platformsOfAccounts(accountIds: readonly AccountId[]): Platform[] {
  const found = new Set(accountIds.map(platformOfAccountId));
  return PLATFORMS.filter((p) => found.has(p));
}

/** What the UI shows for one target account. */
export interface TargetLabel {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string | null;
  result: PlatformResult | null;
}

/**
 * A post's targets with display names: from the accounts the UI knows
 * (connected or demo), else the name saved with the result, else the id.
 */
export function postTargets(
  post: Pick<Post, "accountIds" | "results">,
  accounts: readonly Pick<ConnectedAccountView, "id" | "name" | "handle">[],
): TargetLabel[] {
  return post.accountIds.flatMap((id) => {
    const result = post.results[id] ?? null;
    const platform = result?.platform ?? platformOfAccountId(id);
    if (!platform) return [];
    const known = accounts.find((a) => a.id === id);
    return [{ id, platform, name: known?.name ?? result?.accountName ?? id, handle: known?.handle ?? null, result }];
  });
}

/** Targets not yet published to (the ones a retry would send to). */
export function pendingTargets(post: Pick<Post, "accountIds" | "results">): AccountId[] {
  return post.accountIds.filter((id) => post.results[id]?.status !== "published");
}
