import "server-only";
import { flags } from "../env";
import type { Post } from "../../lib/types";
import { demoPost, demoPosts } from "../demo/posts";
import { getPost, listPosts, type ListPostsOptions } from "../repositories/posts";

/**
 * Where pages get posts from: MongoDB in a live workspace, the sample posts
 * in the demo workspace. Pages call requireUser() first.
 */

export interface PostsView {
  posts: Post[];
  /** True when these are the sample posts. */
  demo: boolean;
}

function inRange(post: Post, from?: Date, to?: Date): boolean {
  if (!from && !to) return true;
  return [post.scheduledAt, post.publishedAt].some((iso) => {
    if (!iso) return false;
    const t = Date.parse(iso);
    return (!from || t >= from.getTime()) && (!to || t < to.getTime());
  });
}

export async function loadPosts(options: ListPostsOptions = {}): Promise<PostsView> {
  if (!flags.storage()) {
    const statuses = options.status === undefined ? null : typeof options.status === "string" ? [options.status] : options.status;
    const posts = demoPosts(new Date()).filter(
      (p) => (!statuses || statuses.includes(p.status)) && inRange(p, options.from, options.to),
    );
    return { posts, demo: true };
  }
  return { posts: await listPosts(options), demo: false };
}

export async function loadPost(id: string): Promise<{ post: Post | null; demo: boolean }> {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) return { post: null, demo: !flags.storage() };
  if (!flags.storage()) return { post: demoPost(id, new Date()), demo: true };
  return { post: await getPost(id), demo: false };
}
