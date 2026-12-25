"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession } from "@/server/auth/session";
import { ForbiddenError, UnauthorizedError, authorize, type Authorized } from "@/server/auth/viewer";
import { deleteWorkspaceAccounts } from "@/server/repositories/accounts";
import { recordAudit } from "@/server/repositories/audit";
import { deleteWorkspaceInboxState } from "@/server/repositories/inbox-state";
import { deleteWorkspaceMetrics } from "@/server/repositories/metrics";
import { deleteUser } from "@/server/repositories/users";
import { deleteWorkspaceRecord, renameWorkspace } from "@/server/repositories/workspaces";
import { clearAnalyticsCache } from "@/server/services/analytics";
import { clearInboxCache } from "@/server/services/inbox";
import { deleteAllWorkspacePosts } from "@/server/services/posts";
import { forgetWaitlistEmail } from "@/server/services/waitlist";
import { deletionConfirmed, parseWorkspaceName } from "@/lib/workspace-settings";

/**
 * The Workspace & privacy page's mutations: rename the workspace, and delete
 * the account with everything in it. Both act only on the caller's own
 * workspace (the scope comes from the session, never from the form).
 */

/** `useActionState` state for the forms on /settings (null before the first submit). */
export type WorkspaceFormState = null | { ok: true; demo: boolean; message: string } | { ok: false; error: string };

async function authorizeWrite(): Promise<Authorized | { error: string }> {
  try {
    return await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { error: err.message };
    throw err;
  }
}

export async function renameWorkspaceAction(_previous: WorkspaceFormState, formData: FormData): Promise<WorkspaceFormState> {
  const parsed = parseWorkspaceName(formData.get("name"));
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: true, demo: true, message: "This is the demo, so nothing was renamed." };

  try {
    await renameWorkspace(auth.scope, parsed.name);
  } catch (err) {
    console.error("[workspace] rename failed:", err instanceof Error ? err.name : "unknown error");
    return { ok: false, error: "Couldn't save the name. Please try again." };
  }
  // The name isn't logged: ids only.
  await recordAudit("workspace.rename", { userId: auth.user.userId, workspaceId: auth.user.workspaceId });
  revalidatePath("/settings");
  return { ok: true, demo: false, message: "Saved." };
}

/**
 * Deletes the signed-in user's account and everything in their workspace,
 * after they type their own email address. Each step deletes by workspace,
 * so if one fails, running it again finishes the job. Signs out and goes to
 * the home page when done.
 */
export async function deleteMyWorkspaceAction(_previous: WorkspaceFormState, formData: FormData): Promise<WorkspaceFormState> {
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: false, error: "The demo has no account to delete." };

  const { scope, user } = auth;
  if (!deletionConfirmed(formData.get("confirmEmail"), user.email)) {
    return { ok: false, error: "Type your email address exactly as shown to confirm." };
  }

  try {
    // Posts first: cancels their scheduled deliveries and deletes uploaded media before the records go.
    await deleteAllWorkspacePosts(scope);
    clearInboxCache(scope);
    clearAnalyticsCache(scope);
    await deleteWorkspaceAccounts(scope);
    await deleteWorkspaceMetrics(scope);
    await deleteWorkspaceInboxState(scope);
    await deleteWorkspaceRecord(scope);
    // Last: with the user gone, every session they still have stops working on its next request.
    await deleteUser(user.userId);
  } catch (err) {
    console.error("[workspace] delete failed:", err instanceof Error ? err.name : "unknown error");
    return { ok: false, error: "Couldn't delete everything. Nothing is lost by trying again, so please try once more." };
  }
  await forgetWaitlistEmail(user.email);
  await recordAudit("workspace.delete", { userId: user.userId, workspaceId: user.workspaceId });
  await endSession();
  redirect("/?deleted=1");
}
