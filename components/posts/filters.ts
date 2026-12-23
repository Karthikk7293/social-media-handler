/**
 * Status filters for the Posts page: which posts each tab shows, and in
 * what order. Pure: used by the server page.
 */
import type { Post, PostStatus } from "@/lib/types";

export type PostFilter = "all" | "scheduled" | "drafts" | "published" | "failed";

export const POST_FILTERS: { id: PostFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "scheduled", label: "Scheduled" },
  { id: "drafts", label: "Drafts" },
  { id: "published", label: "Published" },
  { id: "failed", label: "Failed" },
];

const FILTER_STATUSES: Record<Exclude<PostFilter, "all">, readonly PostStatus[]> = {
  scheduled: ["scheduled", "publishing"],
  drafts: ["draft"],
  published: ["published", "partial"],
  failed: ["failed"],
};

/** Reads ?status=; anything unknown shows everything. Accepts "draft" as well as "drafts". */
export function parsePostFilter(value: string | string[] | undefined): PostFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "draft") return "drafts";
  return POST_FILTERS.some((f) => f.id === raw) ? (raw as PostFilter) : "all";
}

export function matchesFilter(post: Pick<Post, "status">, filter: PostFilter): boolean {
  return filter === "all" || FILTER_STATUSES[filter].includes(post.status);
}

export function countByFilter(posts: readonly Pick<Post, "status">[]): Record<PostFilter, number> {
  const counts = { all: posts.length, scheduled: 0, drafts: 0, published: 0, failed: 0 };
  for (const post of posts) {
    for (const filter of ["scheduled", "drafts", "published", "failed"] as const) {
      if (FILTER_STATUSES[filter].includes(post.status)) counts[filter]++;
    }
  }
  return counts;
}

function isUpcoming(post: Pick<Post, "status">): boolean {
  return post.status === "scheduled" || post.status === "publishing";
}

/** The time a post is "about" for ordering by recency. */
function recency(post: Pick<Post, "publishedAt" | "scheduledAt" | "updatedAt">): string {
  return post.publishedAt ?? post.scheduledAt ?? post.updatedAt;
}

function bySoonest(a: Pick<Post, "scheduledAt">, b: Pick<Post, "scheduledAt">): number {
  if (a.scheduledAt === b.scheduledAt) return 0;
  if (!a.scheduledAt) return 1;
  if (!b.scheduledAt) return -1;
  return a.scheduledAt < b.scheduledAt ? -1 : 1;
}

function byMostRecent(a: Pick<Post, "publishedAt" | "scheduledAt" | "updatedAt">, b: Pick<Post, "publishedAt" | "scheduledAt" | "updatedAt">): number {
  const ra = recency(a);
  const rb = recency(b);
  return ra === rb ? 0 : ra > rb ? -1 : 1;
}

/**
 * Filtered and sorted posts for a tab. Scheduled: soonest first. All:
 * upcoming (scheduled, publishing) soonest first, then the rest newest first.
 * Others: newest first.
 */
export function postsForFilter<T extends Post>(posts: readonly T[], filter: PostFilter): T[] {
  const shown = posts.filter((p) => matchesFilter(p, filter));
  if (filter === "scheduled") return shown.sort(bySoonest);
  if (filter === "all") {
    const upcoming = shown.filter(isUpcoming).sort(bySoonest);
    const rest = shown.filter((p) => !isUpcoming(p)).sort(byMostRecent);
    return [...upcoming, ...rest];
  }
  return shown.sort(byMostRecent);
}
