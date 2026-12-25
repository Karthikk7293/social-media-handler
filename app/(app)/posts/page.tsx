import type { Metadata } from "next";
import { CalendarDays, ListChecks, SquarePen } from "lucide-react";
import { countByFilter, parsePostFilter, postsForFilter, POST_FILTERS, type PostFilter } from "@/components/posts/filters";
import { PostsList } from "@/components/posts/posts-list";
import { StatusTabs } from "@/components/posts/status-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireViewer } from "@/server/auth/viewer";
import { displayAccounts, getWorkspaceMode } from "@/server/services/workspace-mode";
import { loadPosts } from "@/server/services/posts";

export const metadata: Metadata = { title: "Posts" };

/** Retry publishes inside the server action, which runs with this page's time limit. */
export const maxDuration = 300;

const EMPTY: Record<PostFilter, { title: string; description: string }> = {
  all: { title: "No posts yet", description: "Write your first post, then schedule it, publish it now or keep it as a draft." },
  scheduled: { title: "Nothing scheduled", description: "Scheduled posts wait here until they go out. Pick a time in the composer or the calendar." },
  drafts: { title: "No drafts", description: "Save a post as a draft to finish it later." },
  published: { title: "Nothing published yet", description: "Posts that went out show here, with a link to each platform's post." },
  failed: { title: "No failed posts", description: "If a post can't go out, it shows here with the reason and a Retry button." },
};

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  const [mode, params] = await Promise.all([getWorkspaceMode(), searchParams]);
  const filter = parsePostFilter(params.status);

  const { posts } = await loadPosts();
  const counts = countByFilter(posts);
  const shown = postsForFilter(posts, filter);
  const label = POST_FILTERS.find((f) => f.id === filter)?.label ?? "All";
  // Only what the rows need to name each target account; no tokens or ids beyond the account id.
  const accounts = displayAccounts(mode).map((a) => ({ id: a.id, name: a.name, handle: a.handle }));

  return (
    <>
      <PageHeader
        title="Posts"
        description="Everything you've written: what's scheduled, drafts, and how each post did on every platform."
        badge={
          viewer.kind === "user" ? null : viewer.reason === "visitor" ? (
            <DemoBadge href="/login" reason="Sample posts. Nothing is saved. Sign in to write your own." />
          ) : (
            <DemoBadge href="/setup#auth" reason="Sample posts. Nothing is saved until sign-in, MongoDB and the encryption key are added." />
          )
        }
        actions={
          <ButtonLink href="/compose">
            <SquarePen aria-hidden className="size-4" />
            New post
          </ButtonLink>
        }
      />

      <StatusTabs active={filter} counts={counts} />

      {shown.length > 0 ? (
        <PostsList posts={shown} accounts={accounts} heading={`${label} posts`} />
      ) : (
        <Card>
          <EmptyState
            icon={<ListChecks aria-hidden className="size-8" />}
            title={EMPTY[filter].title}
            description={EMPTY[filter].description}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/compose" size="sm">
                  <SquarePen aria-hidden className="size-4" />
                  New post
                </ButtonLink>
                {filter === "scheduled" ? (
                  <ButtonLink href="/calendar" variant="secondary" size="sm">
                    <CalendarDays aria-hidden className="size-4" />
                    Open calendar
                  </ButtonLink>
                ) : null}
              </div>
            }
          />
        </Card>
      )}
    </>
  );
}
