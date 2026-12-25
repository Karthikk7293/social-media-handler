/**
 * Workspace scope: proof that the caller may touch one workspace's data.
 *
 * Every repository function takes a WorkspaceScope as its first argument and
 * puts `workspaceId` into every query, so data from one workspace can't be
 * read or changed through another, even with a guessed id.
 *
 * Only two places create one:
 * - server/auth/viewer.ts, for a signed-in user (their own workspace);
 * - background work (cron, QStash), from the workspaceId stored on the
 *   document being processed.
 * Never build one from request input (a query string, form field or body).
 */

declare const scopeBrand: unique symbol;

export interface WorkspaceScope {
  readonly workspaceId: string;
  readonly [scopeBrand]: true;
}

/** See the rules above before calling this. */
export function trustedScope(workspaceId: string): WorkspaceScope {
  if (!workspaceId) throw new Error("A workspace scope needs a workspace id");
  return { workspaceId } as WorkspaceScope;
}

/** Document ids that are unique per workspace: `${workspaceId}|${key}`. */
export function scopedId(scope: WorkspaceScope, key: string): string {
  return `${scope.workspaceId}|${key}`;
}
