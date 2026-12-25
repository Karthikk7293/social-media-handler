import "server-only";
import type { WorkspaceScope } from "../db/scope";
import { requireViewer, scopeOf } from "../auth/viewer";
import type { Post } from "../../lib/types";
import { demoPost, demoPosts } from "../demo/posts";
import { deleteWorkspacePosts, getPost, listPosts, listQueuedMessageIds, type ListPostsOptions } from "../repositories/posts";
import { deleteWorkspaceMedia } from "./media";
import { cancelPublishMany } from "./scheduler";

/**
 * Where pages get posts from. Each read checks the viewer itself, so a page
 * that forgets to can't leak anything: a demo viewer (the app isn't set up,
 * or a visitor trying the demo) gets the sample posts; a signed-in user gets
 * their own workspace's posts, and only those.
 */

export interface PostsView {
  posts: Post[];
  /** True when these are the sample posts. */
  demo: boolean;
}

const POST_ID = /^[A-Za-z0-9-]{1,64}$/;

function inRange(post: Post, from?: Date, to?: Date): boolean {
  if (!from && !to) return true;
  return [post.scheduledAt, post.publishedAt].some((iso) => {
    if (!iso) return false;
    const t = Date.parse(iso);
    return (!from || t >= from.getTime()) && (!to || t < to.getTime());
  });
}

export async function loadPosts(options: ListPostsOptions = {}): Promise<PostsView> {
  const viewer = await requireViewer();
  if (viewer.kind === "demo") {
    const statuses = options.status === undefined ? null : typeof options.status === "string" ? [options.status] : options.status;
    const posts = demoPosts(new Date()).filter(
      (p) => (!statuses || statuses.includes(p.status)) && inRange(p, options.from, options.to),
    );
    return { posts, demo: true };
  }
  return { posts: await listPosts(scopeOf(viewer), options), demo: false };
}

/** One post of the viewer's workspace (or a sample post), or null when there's no such post there. */
export async function loadPost(id: string): Promise<{ post: Post | null; demo: boolean }> {
  const viewer = await requireViewer();
  const demo = viewer.kind === "demo";
  if (!POST_ID.test(id)) return { post: null, demo };
  if (viewer.kind === "demo") return { post: demoPost(id, new Date()), demo: true };
  return { post: await getPost(scopeOf(viewer), id), demo: false };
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
