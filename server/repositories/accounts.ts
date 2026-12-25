import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { scopedId, trustedScope, type WorkspaceScope } from "../db/scope";
import { decryptSecret, encryptSecret } from "../security/secrets";
import type { AccountId, ConnectedAccountView, Platform } from "../../lib/types";
import type { ConnectResult, StoredAccount, TokenSet } from "../platforms/adapter";
import { deleteAccountMetrics } from "./metrics";

/**
 * Connected social accounts, per workspace. This file is the pattern every
 * repository follows:
 * - every function takes a WorkspaceScope first and filters on its workspaceId;
 * - documents never leave this file: pages get views (ConnectedAccountView)
 *   and only server code gets tokens (StoredAccount, decrypted on demand);
 * - tokens are encrypted at rest.
 *
 * An AccountId (`${platform}:${externalId}`) is unique inside a workspace.
 * Two workspaces may connect the same Instagram account; each keeps its own
 * copy and tokens, so the document _id is scopedId(scope, accountId).
 */

export interface AccountDoc extends Document {
  _id: string;
  workspaceId: string;
  accountId: AccountId;
  platform: Platform;
  externalId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  accessToken: string; // encrypted
  refreshToken: string | null; // encrypted
  tokenExpiresAt: Date | null;
  scopes: string[];
  /** Platform-specific ids, e.g. { pageId } or { channelId }. */
  extra: Record<string, string>;
  connectedAt: Date;
  lastSyncedAt: Date | null;
  status: "active" | "error";
  lastError: string | null;
}

const accounts = defineCollection<AccountDoc>("accounts", [
  { key: { workspaceId: 1, platform: 1, connectedAt: 1 }, name: "workspace_platform" },
]);

export function accountIdFor(platform: Platform, externalId: string): AccountId {
  return `${platform}:${externalId}`;
}

/** The platform an AccountId belongs to, or null if it isn't one. */
export function platformOf(accountId: AccountId): Platform | null {
  const prefix = accountId.split(":", 1)[0];
  return prefix === "instagram" || prefix === "facebook" || prefix === "youtube" || prefix === "x" ? prefix : null;
}

function docId(scope: WorkspaceScope, accountId: AccountId): string {
  return scopedId(scope, accountId);
}

function toView(doc: AccountDoc): ConnectedAccountView {
  return {
    id: doc.accountId,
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

/** The workspace's connected accounts, in platform order, oldest connection first. */
export async function listConnectedAccounts(scope: WorkspaceScope, platform?: Platform): Promise<ConnectedAccountView[]> {
  const docs = await (await accounts())
    .find(platform ? { workspaceId: scope.workspaceId, platform } : { workspaceId: scope.workspaceId })
    .sort({ platform: 1, connectedAt: 1 })
    .toArray();
  return docs.map(toView);
}

/** The account with its decrypted tokens, for calling the platform. Server code only. */
export async function getStoredAccount(scope: WorkspaceScope, accountId: AccountId): Promise<StoredAccount | null> {
  const doc = await (await accounts()).findOne({ _id: docId(scope, accountId), workspaceId: scope.workspaceId });
  if (!doc) return null;
  return {
    id: doc.accountId,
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
    scope,
  };
}

/** Saves (or updates) one connected account in the workspace. Returns its AccountId. */
export async function saveConnectedAccount(scope: WorkspaceScope, platform: Platform, result: ConnectResult): Promise<AccountId> {
  const { tokens, profile } = result;
  const accountId = accountIdFor(platform, profile.externalId);
  const now = new Date();
  await (await accounts()).updateOne(
    { _id: docId(scope, accountId), workspaceId: scope.workspaceId },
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
      $setOnInsert: { workspaceId: scope.workspaceId, accountId, connectedAt: now, lastSyncedAt: null },
    },
    { upsert: true },
  );
  return accountId;
}

export async function updateAccountTokens(scope: WorkspaceScope, accountId: AccountId, tokens: TokenSet): Promise<void> {
  const set: Partial<AccountDoc> = {
    accessToken: encryptSecret(tokens.accessToken),
    status: "active",
    lastError: null,
  };
  if (tokens.refreshToken !== undefined) set.refreshToken = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
  if (tokens.expiresAt !== undefined) set.tokenExpiresAt = tokens.expiresAt;
  if (tokens.scopes !== undefined) set.scopes = tokens.scopes;
  await (await accounts()).updateOne({ _id: docId(scope, accountId), workspaceId: scope.workspaceId }, { $set: set });
}

export async function markAccountSynced(scope: WorkspaceScope, accountId: AccountId): Promise<void> {
  await (await accounts()).updateOne(
    { _id: docId(scope, accountId), workspaceId: scope.workspaceId },
    { $set: { lastSyncedAt: new Date(), status: "active", lastError: null } },
  );
}

export async function markAccountError(scope: WorkspaceScope, accountId: AccountId, message: string): Promise<void> {
  await (await accounts()).updateOne(
    { _id: docId(scope, accountId), workspaceId: scope.workspaceId },
    { $set: { status: "error", lastError: message.slice(0, 500) } },
  );
}

/** Whether the account is still connected in the workspace (cheap; no tokens read). */
export async function accountExists(scope: WorkspaceScope, accountId: AccountId): Promise<boolean> {
  const n = await (await accounts()).countDocuments({ _id: docId(scope, accountId), workspaceId: scope.workspaceId }, { limit: 1 });
  return n > 0;
}

/** Removes the account, its tokens and its stored analytics history. */
export async function disconnectAccount(scope: WorkspaceScope, accountId: AccountId): Promise<void> {
  await (await accounts()).deleteOne({ _id: docId(scope, accountId), workspaceId: scope.workspaceId });
  await deleteAccountMetrics(scope, accountId);
}

/** Removes every connected account and its tokens (workspace deletion). */
export async function deleteWorkspaceAccounts(scope: WorkspaceScope): Promise<void> {
  await (await accounts()).deleteMany({ workspaceId: scope.workspaceId });
}

/**
 * Every connected account in every workspace, for background jobs (the
 * daily sync). Each comes with the scope of the workspace it belongs to,
 * taken from the stored document.
 */
export async function listAccountsForJobs(): Promise<{ scope: WorkspaceScope; accountId: AccountId; platform: Platform }[]> {
  const docs = await (await accounts())
    .find({}, { projection: { workspaceId: 1, accountId: 1, platform: 1 } })
    .sort({ workspaceId: 1, platform: 1 })
    .toArray();
  return docs
    .filter((d) => typeof d.workspaceId === "string" && d.workspaceId !== "")
    .map((d) => ({ scope: trustedScope(d.workspaceId), accountId: d.accountId, platform: d.platform }));
}
