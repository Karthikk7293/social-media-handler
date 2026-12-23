import { CircleAlert, RotateCcw } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { formatDayLong, formatRelative } from "@/lib/format";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { ConnectedAccountView } from "@/lib/types";
import { AccountActions } from "./account-actions";

function displayHandle(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N}\s&]/gu, " ").split(/\s+/).filter((p) => p && p !== "&");
  return (parts.slice(0, 2).map((p) => [...p][0]).join("") || "?").toUpperCase();
}

function Avatar({ account }: { account: ConnectedAccountView }) {
  return (
    <span className="relative inline-flex size-10 shrink-0">
      {account.avatarUrl ? (
        // Avatars come from several platform CDNs; a plain img avoids listing every host for next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={account.avatarUrl}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-10 rounded-full border border-line bg-surface-2 object-cover"
        />
      ) : (
        <span aria-hidden className="inline-flex size-10 items-center justify-center rounded-full bg-surface-3 text-sm font-semibold text-ink-2">
          {initials(account.name)}
        </span>
      )}
      <PlatformIcon platform={account.platform} size={16} className="absolute -right-0.5 -bottom-0.5 rounded-[5px] ring-2 ring-surface" />
    </span>
  );
}

/** One account in a platform section: who it is, its sync state, and what you can do with it. */
export function AccountRow({
  account,
  demo,
  syncDisabledReason,
}: {
  account: ConnectedAccountView;
  /** A demo account: no real actions. */
  demo: boolean;
  syncDisabledReason: string | null;
}) {
  const handle = displayHandle(account.handle);
  const platformName = PLATFORM_INFO[account.platform].name;
  const hasError = !demo && account.status === "error";

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar account={account} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-ink">
              <span className="truncate">{account.name}</span>
              {demo ? <Badge tone="warn">Demo</Badge> : hasError ? <Badge tone="bad">Needs attention</Badge> : <Badge tone="good">Active</Badge>}
            </p>
            <p className="mt-0.5 text-xs text-ink-2">
              {handle ? <span className="text-ink-2">{handle} · </span> : null}
              Connected {formatDayLong(account.connectedAt.slice(0, 10))} ·{" "}
              {account.lastSyncedAt ? (
                <time dateTime={account.lastSyncedAt} title={new Date(account.lastSyncedAt).toUTCString()}>
                  synced {formatRelative(account.lastSyncedAt)}
                </time>
              ) : (
                "not synced yet"
              )}
            </p>
          </div>
        </div>
        <AccountActions
          accountId={account.id}
          label={handle ?? account.name}
          platformName={platformName}
          syncDisabledReason={syncDisabledReason}
          demo={demo}
        />
      </div>

      {hasError ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-bad-soft p-3 text-sm">
          <p className="flex min-w-0 flex-1 gap-2 text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" aria-hidden />
            <span className="break-words">{account.lastError ?? `The last ${platformName} request failed.`}</span>
          </p>
          {/* A plain link: the connect route redirects to the platform. */}
          <a href={`/api/connect/${account.platform}?add=1`} className={buttonClass("secondary", "sm")}>
            <RotateCcw className="size-3.5" aria-hidden />
            Reconnect
          </a>
        </div>
      ) : null}
    </li>
  );
}
