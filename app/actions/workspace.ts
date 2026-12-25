"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession } from "@/server/auth/session";
import { ForbiddenError, UnauthorizedError, authorize, type Authorized } from "@/server/auth/viewer";
import { recordAudit } from "@/server/repositories/audit";
import { renameWorkspace } from "@/server/repositories/workspaces";
import { deleteAccountAndData } from "@/server/services/workspace";
import { deletionConfirmed, parseWorkspaceName } from "@/lib/workspace-settings";

/**
 * The Workspace & privacy page's mutations: rename the workspace, and delete
 * the account with everything in it. Both act only on the caller's own
 * workspace (the scope comes from the session, never from the form).
 */

/** `useActionState` state for the forms on /settings (null before the first submit). */
export type WorkspaceFormState = null | { ok: true; message: string } | { ok: false; error: string };

async function authorizeWrite(options?: { allowIncompleteProfile: boolean }): Promise<Authorized | { error: string }> {
  try {
    return await authorize("workspace:write", options);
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

  try {
    await renameWorkspace(auth.scope, parsed.name);
  } catch (err) {
    console.error("[workspace] rename failed:", err instanceof Error ? err.name : "unknown error");
    return { ok: false, error: "Couldn't save the name. Please try again." };
  }
  // The name isn't logged: ids only.
  await recordAudit("workspace.rename", { userId: auth.user.userId, workspaceId: auth.user.workspaceId });
  revalidatePath("/settings");
  return { ok: true, message: "Saved." };
}

/**
 * Deletes the signed-in user's account and everything in their workspace,
 * after they type their own email address. Each step deletes by workspace,
 * so if one fails, running it again finishes the job. Signs out and goes to
 * the home page when done.
 */
export async function deleteMyWorkspaceAction(_previous: WorkspaceFormState, formData: FormData): Promise<WorkspaceFormState> {
  // Also offered on /welcome, to someone who'd rather not finish their profile.
  const auth = await authorizeWrite({ allowIncompleteProfile: true });
  if ("error" in auth) return { ok: false, error: auth.error };

  const { scope, user } = auth;
  if (!deletionConfirmed(formData.get("confirmEmail"), user.email)) {
    return { ok: false, error: "Type your email address exactly as shown to confirm." };
  }

  try {
    // Subscription, posts and media, accounts and tokens, analytics, inbox marks, the workspace,
    // outstanding emailed links, and last the user (server/services/workspace.ts).
    await deleteAccountAndData(scope, user.userId);
  } catch (err) {
    console.error("[workspace] delete failed:", err instanceof Error ? err.name : "unknown error");
    return { ok: false, error: "Couldn't delete everything. Nothing is lost by trying again, so please try once more." };
  }
  await recordAudit("workspace.delete", { userId: user.userId, workspaceId: user.workspaceId });
  await endSession();
  redirect("/?deleted=1");
}
