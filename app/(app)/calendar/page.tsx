import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { CalendarView } from "@/components/calendar/calendar-view";
import { ButtonLink } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireViewer } from "@/server/auth/viewer";
import { displayAccounts, getWorkspaceMode } from "@/server/services/workspace-mode";
import { parseMonthParam } from "@/lib/posts/calendar";
import { loadPosts } from "@/server/services/posts";

export const metadata: Metadata = { title: "Calendar" };

/**
 * The UTC window to load posts for: the month on show plus the months either
 * side, so the padded grid days and any timezone offset are covered. With no
 * ?month= the browser shows its own current month, which is always within a
 * month of the current UTC month.
 */
function fetchWindow(monthParam: string | null): { from: Date; to: Date } {
  const ref = parseMonthParam(monthParam);
  const now = new Date();
  const year = ref ? ref.year : now.getUTCFullYear();
  const month = ref ? ref.month : now.getUTCMonth();
  return { from: new Date(Date.UTC(year, month - 1, 1)), to: new Date(Date.UTC(year, month + 2, 1)) };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const viewer = await requireViewer();
  const mode = await getWorkspaceMode();
  const params = await searchParams;
  const raw = typeof params.month === "string" ? params.month : null;
  const monthParam = parseMonthParam(raw) ? raw : null;
  const { posts } = await loadPosts(fetchWindow(monthParam));
  const accounts = displayAccounts(mode).map((a) => ({ id: a.id, name: a.name, handle: a.handle }));

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Everything planned, scheduled and published, by day. Open a post to edit it, or start a new one on any upcoming day."
        badge={
          viewer.kind === "user" ? null : viewer.reason === "visitor" ? (
            <DemoBadge href="/login" reason="Sample posts. Nothing you move or create is saved. Sign in to plan your own." />
          ) : (
            <DemoBadge
              href="/setup#auth"
              reason="Sample posts. Nothing you move or create is saved until sign-in, MongoDB and the encryption key are added."
            />
          )
        }
        actions={
          <ButtonLink href="/compose">
            <Plus aria-hidden className="size-4" />
            New post
          </ButtonLink>
        }
      />
      <CalendarView posts={posts} accounts={accounts} monthParam={monthParam} />
    </>
  );
}
