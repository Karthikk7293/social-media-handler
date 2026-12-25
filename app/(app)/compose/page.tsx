import { can } from "@/server/auth/access";
import type { Metadata } from "next";
import { FileQuestion } from "lucide-react";
import { Composer } from "@/components/compose/composer";
import type { ComposerInitial, ComposerPlatform } from "@/components/compose/types";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireViewer } from "@/server/auth/viewer";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import { PLATFORMS } from "@/lib/platforms/meta";
import { parseDayParam } from "@/lib/posts/calendar";
import { loadPost } from "@/server/services/posts";
import type { PostStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Compose" };

/** "Publish now" publishes inside the server action, which runs with this page's time limit. */
export const maxDuration = 300;

const EDITABLE: readonly PostStatus[] = ["draft", "scheduled", "failed", "partial"];

function first(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;
}

export default async function ComposePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  const [mode, params] = await Promise.all([getWorkspaceMode(), searchParams]);
  const id = first(params.id);
  const date = parseDayParam(first(params.date));
  const demo = viewer.kind === "demo";
  // A signed-out visitor trying the demo of a live app: invite them to sign in, not to add keys.
  const visitor = viewer.kind === "demo" && viewer.reason === "visitor";

  const { post } = id ? await loadPost(id) : { post: null };
  const badge = visitor ? (
    <DemoBadge href="/login" reason="Sample workspace: posts aren't saved or published. Sign in to post to your own accounts." />
  ) : demo ? (
    <DemoBadge
      href="/setup#auth"
      reason="Demo workspace: posts aren't saved or published. Add sign-in, MongoDB and the encryption key to go live."
    />
  ) : null;

  if (id && !post) {
    return (
      <>
        <PageHeader title="Compose" badge={badge} />
        <Card>
          <EmptyState
            icon={<FileQuestion className="size-8" />}
            title="This post doesn't exist"
            description="It may have been deleted. Start a new post instead."
            action={<ButtonLink href="/compose">New post</ButtonLink>}
          />
        </Card>
      </>
    );
  }

  // Published (or publishing) posts can't change: the composer starts a new post from a copy.
  const editable = post !== null && EDITABLE.includes(post.status);
  const initial: ComposerInitial = post
    ? {
        id: editable ? post.id : null,
        status: editable ? post.status : null,
        text: post.text,
        accountIds: post.accountIds,
        overrides: post.overrides,
        media: post.media,
        scheduledAt: editable ? post.scheduledAt : null,
        date: null,
      }
    : { id: null, status: null, text: "", accountIds: [], overrides: {}, media: [], scheduledAt: null, date };

  const platforms: ComposerPlatform[] = PLATFORMS.map((p) => {
    const pm = mode.platforms[p];
    return {
      platform: p,
      state: pm.state,
      livePublishing: pm.livePublishing,
      reason: pm.reason,
      accounts: pm.displayAccounts.map((a) => ({ id: a.id, platform: a.platform, name: a.name, handle: a.handle, status: a.status })),
    };
  });

  const title = post && editable ? (post.status === "scheduled" ? "Edit scheduled post" : post.status === "draft" ? "Edit draft" : "Fix and retry") : "Compose";
  const description =
    post && !editable
      ? "This post has already gone out, so it can't be changed. Anything you do here makes a new post."
      : "Write once, tailor it per platform, then save it, schedule it or publish it now.";

  return (
    <>
      <PageHeader title={title} description={description} badge={badge} />
      <Composer
        key={post?.id ?? `new-${date ?? ""}`}
        initial={initial}
        platforms={platforms}
        workspace={{ demo, visitor, uploads: !demo && mode.media, scheduler: mode.scheduler, canSetup: can(viewer, "setup:view") }}
      />
    </>
  );
}
