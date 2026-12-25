import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { scopedId, type WorkspaceScope } from "../db/scope";

/**
 * Read/replied state for inbox items fetched live from the platforms.
 * _id is scopedId(scope, inboxItemId).
 */
export interface InboxStateDoc extends Document {
  _id: string;
  workspaceId: string;
  itemId: string;
  read: boolean;
  readAt: Date | null;
  repliedAt: Date | null;
}

export const inboxStateCollection = defineCollection<InboxStateDoc>("inbox_state", [
  { key: { workspaceId: 1 }, name: "workspace" },
]);

export function inboxStateId(scope: WorkspaceScope, itemId: string): string {
  return scopedId(scope, itemId);
}

/** Removes the workspace's read/replied marks (workspace deletion). */
export async function deleteWorkspaceInboxState(scope: WorkspaceScope): Promise<void> {
  await (await inboxStateCollection()).deleteMany({ workspaceId: scope.workspaceId });
}
