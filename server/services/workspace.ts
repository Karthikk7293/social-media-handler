import "server-only";
import { requireUserViewer, scopeOf } from "../auth/viewer";
import { getWorkspace, workspaceDisplayName } from "../repositories/workspaces";

/** What the Workspace & privacy page shows about the signed-in user's workspace. */
export interface WorkspaceSettings {
  name: string;
  /** ISO date, or null if the record is missing (it's recreated on the next sign-in). */
  createdAt: string | null;
}

/** The signed-in user's own workspace. Redirects to /login for anyone else, demo viewers included. */
export async function getWorkspaceSettings(): Promise<WorkspaceSettings> {
  const user = await requireUserViewer();
  const workspace = await getWorkspace(scopeOf(user));
  return {
    name: workspace?.name ?? workspaceDisplayName(user.name, user.email),
    createdAt: workspace?.createdAt ?? null,
  };
}
