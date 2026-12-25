import "server-only";
import type { WorkspaceScope } from "../db/scope";
import { requireUser, scopeOf } from "../auth/viewer";
import type { Post } from "../../lib/types";
import { deleteWorkspacePosts, getPost, listPosts, listQueuedMessageIds, type ListPostsOptions } from "../repositories/posts";
import { deleteWorkspaceMedia } from "./media";
import { cancelPublishMany } from "./scheduler";

/**
 * Where pages get posts from. Each read checks the viewer itself, so a page
 * that forgets to can't leak anything: only a signed-in user gets here, and
 * only their own workspace's posts.
 */

const POST_ID = /^[A-Za-z0-9-]{1,64}$/;

export async function loadPosts(options: ListPostsOptions = {}): Promise<{ posts: Post[] }> {
  const viewer = await requireUser();
  return { posts: await listPosts(scopeOf(viewer), options) };
}

/** One post of the viewer's workspace, or null when there's no such post there. */
export async function loadPost(id: string): Promise<{ post: Post | null }> {
  const viewer = await requireUser();
  if (!POST_ID.test(id)) return { post: null };
  return { post: await getPost(scopeOf(viewer), id) };
}

/**
 * Workspace deletion: removes every post, cancels their queued QStash
 * messages and deletes the workspace's uploads from Cloudinary. The posts
 * go first; the rest is best effort (a message that still arrives finds no
 * post and is ignored), so only a database failure makes this throw.
 */
export async function deleteAllWorkspacePosts(scope: WorkspaceScope): Promise<void> {
  const messageIds = await listQueuedMessageIds(scope);
  await deleteWorkspacePosts(scope);
  await cancelPublishMany(messageIds);
  await deleteWorkspaceMedia(scope);
}
