"use client";

import type { Post } from "@/lib/types";
import type { AccountLabel } from "./account-chips";
import { PostRow } from "./post-row";

/** The rows on the Posts page. */
export function PostsList({ posts, accounts, heading }: { posts: Post[]; accounts: AccountLabel[]; heading: string }) {
  return (
    <section aria-labelledby="posts-list-heading" className="print-plain rounded-xl border border-line bg-surface">
      <h2 id="posts-list-heading" className="sr-only">
        {heading}
      </h2>
      <ul className="divide-y divide-line">
        {posts.map((post) => (
          <li key={post.id} className="cv-auto [--cv-size:120px]">
            <PostRow post={post} accounts={accounts} />
          </li>
        ))}
      </ul>
    </section>
  );
}
