import "server-only";
import { accountsCollection, metricsCollection, type AccountDoc } from "../db/mongo";
import { decryptSecret, encryptSecret } from "../security/secrets";
import type { AccountId, ConnectedAccountView, Platform } from "../../lib/types";
import type { ConnectResult, StoredAccount, TokenSet } from "../platforms/adapter";

/**
 * Connected accounts in MongoDB. Several accounts per platform are allowed;
 * each is keyed by `${platform}:${externalId}`, so reconnecting the same
 * account updates it instead of adding a duplicate. Tokens are encrypted at
 * rest and only decrypted inside getStoredAccount(). Callers must have
 * checked flags.storage() and the user's session first.
 */

export function accountIdFor(platform: Platform, externalId: string): AccountId {
  return `${platform}:${externalId}`;
}

/** The platform an AccountId belongs to, or null if it isn't one. */
export function platformOf(accountId: AccountId): Platform | null {
  const prefix = accountId.split(":", 1)[0];
  return prefix === "instagram" || prefix === "facebook" || prefix === "youtube" || prefix === "x" ? prefix : null;
}

function toView(doc: AccountDoc): ConnectedAccountView {
  return {
    id: doc._id,
    platform: doc.platform,
    externalId: doc.externalId,
    name: doc.name,
    handle: doc.handle,
    avatarUrl: doc.avatarUrl,
    connectedAt: doc.connectedAt.toISOString(),
    lastSyncedAt: doc.lastSyncedAt ? doc.lastSyncedAt.toISOString() : null,
    status: doc.status,
    lastError: doc.lastError,
  };
}

/** Every connected account, grouped by platform order, oldest connection first. */
export async function listConnectedAccounts(platform?: Platform): Promise<ConnectedAccountView[]> {
  const docs = await (await accountsCollection())
    .find(platform ? { platform } : {})
    .sort({ platform: 1, connectedAt: 1 })
    .toArray();
  return docs.map(toView);
}

export async function getStoredAccount(accountId: AccountId): Promise<StoredAccount | null> {
  const doc = await (await accountsCollection()).findOne({ _id: accountId });
  if (!doc) return null;
  return {
    id: doc._id,
    platform: doc.platform,
    externalId: doc.externalId,
    name: doc.name,
    handle: doc.handle,
    avatarUrl: doc.avatarUrl,
    accessToken: decryptSecret(doc.accessToken),
    refreshToken: doc.refreshToken ? decryptSecret(doc.refreshToken) : null,
    tokenExpiresAt: doc.tokenExpiresAt,
    scopes: doc.scopes,
    extra: doc.extra ?? {},
  };
}

/** Saves (or updates) one connected account. Returns its AccountId. */
export async function saveConnectedAccount(platform: Platform, result: ConnectResult): Promise<AccountId> {
  const { tokens, profile } = result;
  const id = accountIdFor(platform, profile.externalId);
  const now = new Date();
  await (await accountsCollection()).updateOne(
    { _id: id },
    {
      $set: {
        platform,
        externalId: profile.externalId,
        name: profile.name,
        handle: profile.handle,
        avatarUrl: profile.avatarUrl,
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
        tokenExpiresAt: tokens.expiresAt ?? null,
        scopes: tokens.scopes ?? [],
        extra: profile.extra ?? {},
        status: "active",
        lastError: null,
      },
      $setOnInsert: { connectedAt: now, lastSyncedAt: null },
    },
    { upsert: true },
  );
  return id;
}

export async function updateAccountTokens(accountId: AccountId, tokens: TokenSet): Promise<void> {
  const set: Partial<AccountDoc> = {
    accessToken: encryptSecret(tokens.accessToken),
    status: "active",
    lastError: null,
  };
  if (tokens.refreshToken !== undefined) set.refreshToken = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
  if (tokens.expiresAt !== undefined) set.tokenExpiresAt = tokens.expiresAt;
  if (tokens.scopes !== undefined) set.scopes = tokens.scopes;
  await (await accountsCollection()).updateOne({ _id: accountId }, { $set: set });
}

export async function markAccountSynced(accountId: AccountId): Promise<void> {
  await (await accountsCollection()).updateOne({ _id: accountId }, { $set: { lastSyncedAt: new Date(), status: "active", lastError: null } });
}

export async function markAccountError(accountId: AccountId, message: string): Promise<void> {
  await (await accountsCollection()).updateOne({ _id: accountId }, { $set: { status: "error", lastError: message.slice(0, 500) } });
}

/** Removes the account, its tokens and its stored analytics history. */
export async function disconnectAccount(accountId: AccountId): Promise<void> {
  await (await accountsCollection()).deleteOne({ _id: accountId });
  await (await metricsCollection()).deleteMany({ accountId });
}
