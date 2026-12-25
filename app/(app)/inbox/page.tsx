import type { Metadata } from "next";
import { InboxNotices } from "@/components/inbox/inbox-notices";
import { InboxView } from "@/components/inbox/inbox-view";
import { demoSummary } from "@/components/inbox/model";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { ACCOUNT_ID_PATTERN, INBOX_ID_PATTERN } from "@/lib/inbox/filter";
import { requireUser } from "@/server/auth/viewer";
import { getInbox } from "@/server/services/inbox";
import { isPlatform } from "@/lib/platforms/meta";

export const metadata: Metadata = { title: "Inbox" };

/** Accounts are fetched with a 12s timeout each, and replies (server actions on this page) can take ~20s. */
export const maxDuration = 60;

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * Unified inbox. Optional query params pre-select a view:
 * ?platform=instagram, ?account=instagram:123, ?item=instagram:456.
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Signed-out visitors see the interactive demo. getInbox checks again itself.
  await requireUser();
  const [data, params] = await Promise.all([getInbox(), searchParams]);

  const platformParam = first(params.platform);
  const accountParam = first(params.account);
  const itemParam = first(params.item);
  const summary = demoSummary(data.statuses);

  return (
    <>
      <PageHeader
        title="Inbox"
        description="Comments, direct messages and mentions from every connected account in one place. Reply without switching apps."
        badge={summary ? <DemoBadge reason={summary.reason} href={summary.href} /> : null}
      />
      <InboxNotices statuses={data.statuses} readStateError={data.readStateError} />
      <InboxView
        items={data.items}
        statuses={data.statuses}
        nowIso={data.fetchedAt}
        initialPlatform={isPlatform(platformParam) ? platformParam : null}
        initialAccountId={accountParam && ACCOUNT_ID_PATTERN.test(accountParam) ? accountParam : null}
        initialItemId={itemParam && INBOX_ID_PATTERN.test(itemParam) ? itemParam : null}
      />
    </>
  );
}
