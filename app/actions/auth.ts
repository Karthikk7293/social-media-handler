"use server";

import { redirect } from "next/navigation";
import { endSession } from "@/server/auth/session";
import { authorize, getViewer } from "@/server/auth/viewer";
import { recordAudit } from "@/server/repositories/audit";
import { bumpSessionVersion } from "@/server/repositories/users";

export async function signOutAction(): Promise<void> {
  const viewer = await getViewer();
  await endSession();
  if (viewer?.kind === "user") await recordAudit("auth.signout", { userId: viewer.userId, workspaceId: viewer.workspaceId });
  redirect("/login");
}

/** Signs out on every device: every existing session cookie stops working. */
export async function signOutEverywhereAction(): Promise<void> {
  const { user } = await authorize("workspace:write", { allowIncompleteProfile: true });
  await bumpSessionVersion(user.userId);
  await recordAudit("auth.signout_everywhere", { userId: user.userId, workspaceId: user.workspaceId });
  await endSession();
  redirect("/login");
}
