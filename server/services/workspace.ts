import "server-only";
import { requireUser, scopeOf } from "../auth/viewer";
import type { WorkspaceScope } from "../db/scope";
import { deleteWorkspaceAccounts, listConnectedAccounts } from "../repositories/accounts";
import { deleteEmailTokensForUser } from "../repositories/auth-tokens";
import { getBilling } from "../repositories/billing";
import { deleteWorkspaceInboxState } from "../repositories/inbox-state";
import { deleteWorkspaceMetrics } from "../repositories/metrics";
import { countPostsByStatus } from "../repositories/posts";
import { deleteUser } from "../repositories/users";
import { deleteWorkspaceRecord, getWorkspace, workspaceDisplayName } from "../repositories/workspaces";
import { clearAnalyticsCache } from "./analytics";
import { endBillingForDeletedWorkspace } from "./billing";
import { clearInboxCache } from "./inbox";
import { deleteAllWorkspacePosts } from "./posts";

/** What the Workspace & privacy page shows about the signed-in user's workspace. */
export interface WorkspaceSettings {
  name: string;
  /** ISO date, or null if the record is missing (it's recreated on the next sign-in). */
  createdAt: string | null;
}

/** The signed-in user's own workspace. Anyone else sees the interactive demo instead. */
export async function getWorkspaceSettings(): Promise<WorkspaceSettings> {
  const user = await requireUser();
  const workspace = await getWorkspace(scopeOf(user));
  return {
    name: workspace?.name ?? workspaceDisplayName(user.name, user.email),
    createdAt: workspace?.createdAt ?? null,
  };
}

/**
 * Whether the workspace holds anything yet: a connected account, a post or
 * a subscription. /welcome deletes an account that turns out to be under 18
 * only while it's still empty.
 */
export async function workspaceHasData(scope: WorkspaceScope): Promise<boolean> {
  const [accounts, posts, billing] = await Promise.all([listConnectedAccounts(scope), countPostsByStatus(scope), getBilling(scope)]);
  return accounts.length > 0 || Object.values(posts).some((n) => (n ?? 0) > 0) || billing !== null;
}

/**
 * Deletes a user and everything in their workspace. The caller has checked
 * who is asking (the scope and user id come from the session). Each step
 * deletes by workspace or user, so if one fails, running it again finishes
 * the job.
 */
export async function deleteAccountAndData(scope: WorkspaceScope, userId: string): Promise<void> {
  // Before any data goes: cancel a Pro subscription straight away (best effort), so a deleted account is never charged.
  await endBillingForDeletedWorkspace(scope, userId);
  // Posts next: cancels their scheduled deliveries and deletes uploaded media before the records go.
  await deleteAllWorkspacePosts(scope);
  clearInboxCache(scope);
  clearAnalyticsCache(scope);
  await deleteWorkspaceAccounts(scope);
  await deleteWorkspaceMetrics(scope);
  await deleteWorkspaceInboxState(scope);
  await deleteWorkspaceRecord(scope);
  // Outstanding "confirm your email" and "reset your password" links.
  await deleteEmailTokensForUser(userId);
  // Last: with the user gone, every session they still have stops working on its next request.
  await deleteUser(userId);
}
