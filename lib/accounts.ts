import "server-only";
import { accountsCollection, type AccountDoc } from "./db/mongo";
import { decryptSecret, encryptSecret } from "./secrets";
import type { ConnectedAccountView, Platform } from "./types";
import type { ConnectResult, StoredAccount, TokenSet } from "./platforms/adapter";

/**
 * Connected accounts in MongoDB: one per platform. Tokens are encrypted at
 * rest and only decrypted inside getStoredAccount(). Callers must have
 * checked flags.storage() and the user's session first.
 */

function toView(doc: AccountDoc): ConnectedAccountView {
  return {
    platform: doc._id,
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

export async function listConnectedAccounts(): Promise<ConnectedAccountView[]> {
  const docs = await (await accountsCollection()).find({}).toArray();
  return docs.map(toView);
}

export async function getStoredAccount(platform: Platform): Promise<StoredAccount | null> {
  const doc = await (await accountsCollection()).findOne({ _id: platform });
  if (!doc) return null;
  return {
    platform,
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

export async function saveConnectedAccount(platform: Platform, result: ConnectResult): Promise<void> {
  const { tokens, profile } = result;
  const now = new Date();
  await (await accountsCollection()).updateOne(
    { _id: platform },
    {
      $set: {
        externalId: profile.externalId,
        name: profile.name,
        handle: profile.handle,
        avatarUrl: profile.avatarUrl,
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
        tokenExpiresAt: tokens.expiresAt ?? null,
        scopes: tokens.scopes ?? [],
        extra: profile.extra ?? {},
        connectedAt: now,
        status: "active",
        lastError: null,
      },
      $setOnInsert: { lastSyncedAt: null },
    },
    { upsert: true },
  );
}

export async function updateAccountTokens(platform: Platform, tokens: TokenSet): Promise<void> {
  const set: Partial<AccountDoc> = {
    accessToken: encryptSecret(tokens.accessToken),
    status: "active",
    lastError: null,
  };
  if (tokens.refreshToken !== undefined) set.refreshToken = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
  if (tokens.expiresAt !== undefined) set.tokenExpiresAt = tokens.expiresAt;
  if (tokens.scopes !== undefined) set.scopes = tokens.scopes;
  await (await accountsCollection()).updateOne({ _id: platform }, { $set: set });
}

export async function markAccountSynced(platform: Platform): Promise<void> {
  await (await accountsCollection()).updateOne({ _id: platform }, { $set: { lastSyncedAt: new Date(), status: "active", lastError: null } });
}

export async function markAccountError(platform: Platform, message: string): Promise<void> {
  await (await accountsCollection()).updateOne({ _id: platform }, { $set: { status: "error", lastError: message.slice(0, 500) } });
}

export async function disconnectAccount(platform: Platform): Promise<void> {
  await (await accountsCollection()).deleteOne({ _id: platform });
}
