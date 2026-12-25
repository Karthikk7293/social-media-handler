import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import type { InboxPlatformStatus } from "@/lib/inbox/filter";
import { PLATFORM_INFO } from "@/lib/platforms/meta";

/**
 * Inline notices for live accounts whose fetch failed this time (the rest of
 * the inbox still shows), and for read state that couldn't be loaded.
 */
export function InboxNotices({ statuses, readStateError }: { statuses: InboxPlatformStatus[]; readStateError: boolean }) {
  // Only live accounts can fail to load, and those are fixed on Accounts.
  const failing = statuses.flatMap((s) => s.accounts.filter((a) => a.error));
  if (failing.length === 0 && !readStateError) return null;

  return (
    <div className="mb-4 flex flex-col gap-2">
      {failing.map((account) => (
        <div key={account.id} className="flex items-start gap-3 rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-sm text-ink">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-bad" />
          <p className="min-w-0">
            <strong className="font-semibold">
              Couldn&apos;t load {PLATFORM_INFO[account.platform].name} ({account.name}).
            </strong>{" "}
            <span className="break-words">{account.error}</span>{" "}
            <Link href="/accounts" className="font-medium text-accent-text underline underline-offset-2">
              Check the connection on Accounts
            </Link>
          </p>
        </div>
      ))}
      {readStateError ? (
        <div className="flex items-start gap-3 rounded-lg border border-warn/60 bg-warn-soft px-4 py-3 text-sm text-ink">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong className="font-semibold">Read state is unavailable.</strong> The database didn&apos;t answer, so some
            conversations you already read may show as unread. Try Refresh in a moment.
          </p>
        </div>
      ) : null}
    </div>
  );
}
