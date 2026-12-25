import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { scopedId, type WorkspaceScope } from "../db/scope";

/**
 * Read/replied state for inbox items fetched live from the platforms, per
 * workspace: each workspace marks its own copy of an item read, so two
 * workspaces that connected the same account don't see each other's marks.
 * _id is scopedId(scope, inboxItemId); every filter also has workspaceId.
 * Documents never leave this file: callers get InboxReadState.
 */
export interface InboxStateDoc extends Document {
  _id: string;
  workspaceId: string;
  itemId: string;
  read: boolean;
  readAt: Date | null;
  repliedAt: Date | null;
}

/** What the inbox needs to know about one item's saved state. */
export interface InboxReadState {
  read: boolean;
  readAt: Date | null;
  repliedAt: Date | null;
}

/** Repository-internal: use the functions below. */
const inboxStateCollection = defineCollection<InboxStateDoc>("inbox_state", [
  { key: { workspaceId: 1 }, name: "workspace" },
]);

export function inboxStateId(scope: WorkspaceScope, itemId: string): string {
  return scopedId(scope, itemId);
}

/** Saved state for these items in the workspace, by item id. Items with nothing saved aren't in the map. */
export async function getInboxStates(scope: WorkspaceScope, itemIds: readonly string[]): Promise<Map<string, InboxReadState>> {
  const unique = [...new Set(itemIds)];
  if (unique.length === 0) return new Map();
  const docs = await (await inboxStateCollection())
    .find(
      { _id: { $in: unique.map((id) => inboxStateId(scope, id)) }, workspaceId: scope.workspaceId },
      { projection: { itemId: 1, read: 1, readAt: 1, repliedAt: 1 } },
    )
    .toArray();
  return new Map(
    docs.map((doc) => [doc.itemId, { read: doc.read === true, readAt: doc.readAt ?? null, repliedAt: doc.repliedAt ?? null }]),
  );
}

/** Marks items read (now) or unread in the workspace. Returns how many were saved. */
export async function setInboxRead(scope: WorkspaceScope, itemIds: readonly string[], read: boolean, now: Date = new Date()): Promise<number> {
  const unique = [...new Set(itemIds)];
  if (unique.length === 0) return 0;
  await (await inboxStateCollection()).bulkWrite(
    unique.map((itemId) => ({
      updateOne: {
        filter: { _id: inboxStateId(scope, itemId), workspaceId: scope.workspaceId },
        update: {
          $set: { read, readAt: read ? now : null },
          $setOnInsert: { workspaceId: scope.workspaceId, itemId, repliedAt: null },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return unique.length;
}

/** A reply went out: the item is read and replied, as of now. */
export async function markInboxReplied(scope: WorkspaceScope, itemId: string, now: Date = new Date()): Promise<void> {
  await (await inboxStateCollection()).updateOne(
    { _id: inboxStateId(scope, itemId), workspaceId: scope.workspaceId },
    { $set: { read: true, readAt: now, repliedAt: now }, $setOnInsert: { workspaceId: scope.workspaceId, itemId } },
    { upsert: true },
  );
}

/** Removes the workspace's read/replied marks (workspace deletion). */
export async function deleteWorkspaceInboxState(scope: WorkspaceScope): Promise<void> {
  await (await inboxStateCollection()).deleteMany({ workspaceId: scope.workspaceId });
}
