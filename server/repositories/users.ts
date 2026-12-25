import "server-only";
import { randomUUID } from "node:crypto";
import type { UserRecord } from "../auth/access";
import { defineCollection } from "../db/client";
import { createWorkspace, workspaceDisplayName } from "./workspaces";

/**
 * People who have signed in. Created on first Google sign-in, each with a
 * private workspace of their own. Only server/auth reads these; pages get a
 * Viewer (server/auth/viewer.ts), never the record.
 */
export interface UserDoc extends UserRecord {
  createdAt: Date;
  lastSignInAt: Date;
}

const users = defineCollection<UserDoc>("users", [
  { key: { email: 1 }, name: "email_unique", unique: true },
  { key: { workspaceId: 1 }, name: "workspace" },
]);

export interface GoogleProfile {
  email: string;
  name: string | null;
  picture: string | null;
}

/**
 * Signs a person in: creates their user and workspace on first sign-in,
 * refreshes name and picture after that. Safe when two sign-ins race: the
 * email index is unique and only the inserted record's workspace is created.
 */
export async function upsertUserOnSignIn(profile: GoogleProfile): Promise<UserDoc> {
  const email = profile.email.toLowerCase();
  const now = new Date();
  const newWorkspaceId = randomUUID();
  const col = await users();
  const filter = { email };
  const update = {
    $set: { name: profile.name, picture: profile.picture, lastSignInAt: now },
    $setOnInsert: {
      _id: randomUUID(),
      email,
      workspaceId: newWorkspaceId,
      status: "active" as const,
      sessionVersion: 1,
      createdAt: now,
    },
  };
  let user: UserDoc | null;
  try {
    user = await col.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" });
  } catch (err) {
    // A parallel first sign-in inserted the same email between our find and insert.
    if ((err as { code?: number }).code !== 11000) throw err;
    user = await col.findOneAndUpdate(filter, { $set: update.$set }, { returnDocument: "after" });
  }
  if (!user) throw new Error("Could not save the user");
  // Idempotent: creates the workspace if this was the first sign-in, or repairs a missing one.
  await createWorkspace(user.workspaceId, { ownerId: user._id, name: workspaceDisplayName(user.name, user.email) });
  return user;
}

export async function findUserById(userId: string): Promise<UserDoc | null> {
  return (await users()).findOne({ _id: userId });
}

/** Signs the user out on every device: their existing session cookies stop matching. */
export async function bumpSessionVersion(userId: string): Promise<void> {
  await (await users()).updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } });
}

export async function deleteUser(userId: string): Promise<void> {
  await (await users()).deleteOne({ _id: userId });
}
