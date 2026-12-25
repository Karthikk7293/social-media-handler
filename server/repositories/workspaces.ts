import "server-only";
import { defineCollection } from "../db/client";
import type { WorkspaceScope } from "../db/scope";

/**
 * A workspace holds one person's connected accounts, posts, analytics and
 * inbox state. Every other collection stores a workspaceId and is only ever
 * queried with one (server/db/scope.ts).
 */
export interface WorkspaceDoc {
  _id: string;
  name: string;
  ownerId: string;
  plan: "free";
  createdAt: Date;
}

const workspaces = defineCollection<WorkspaceDoc>("workspaces", [{ key: { ownerId: 1 }, name: "owner" }]);

export function workspaceDisplayName(name: string | null, email: string): string {
  const who = name?.trim() || email.split("@")[0];
  return `${who}'s workspace`.slice(0, 80);
}

/** Creates the workspace if it doesn't exist yet. */
export async function createWorkspace(workspaceId: string, init: { ownerId: string; name: string }): Promise<void> {
  await (await workspaces()).updateOne(
    { _id: workspaceId },
    { $setOnInsert: { name: init.name, ownerId: init.ownerId, plan: "free", createdAt: new Date() } },
    { upsert: true },
  );
}

export interface WorkspaceView {
  id: string;
  name: string;
  plan: "free";
  createdAt: string;
}

export async function getWorkspace(scope: WorkspaceScope): Promise<WorkspaceView | null> {
  const doc = await (await workspaces()).findOne({ _id: scope.workspaceId });
  return doc ? { id: doc._id, name: doc.name, plan: doc.plan, createdAt: doc.createdAt.toISOString() } : null;
}

export async function renameWorkspace(scope: WorkspaceScope, name: string): Promise<void> {
  await (await workspaces()).updateOne({ _id: scope.workspaceId }, { $set: { name: name.trim().slice(0, 80) } });
}

export async function deleteWorkspaceRecord(scope: WorkspaceScope): Promise<void> {
  await (await workspaces()).deleteOne({ _id: scope.workspaceId });
}
