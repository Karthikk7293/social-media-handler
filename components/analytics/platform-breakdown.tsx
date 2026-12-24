import Link from "next/link";
import type { SourceInfo } from "@/lib/analytics/aggregate";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { AccountId, Platform } from "@/lib/types";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PlatformLabel } from "@/components/ui/platform-icon";
import { BarList, type BarRow } from "./bar-list";
import { formatMetric, hrefWith, type MetricFormat } from "./format";

interface Entry {
  value: number | null;
  change: number | null;
  /** e.g. "18.4K followers · 5.2% engagement". */
  note?: string;
}

export interface BreakdownAccount extends Entry {
  id: AccountId;
  name: string;
  handle: string | null;
  error?: string | null;
}

export interface BreakdownGroup extends Entry {
  platform: Platform;
  source: SourceInfo;
  accounts: BreakdownAccount[];
}

/** Where to go to make a platform live. */
export function demoBadgeHref(source: SourceInfo): string {
  return source.state === "not-connected" ? "/accounts?connect=1" : "/settings";
}

function byValue<T extends { value: number | null }>(a: T, b: T): number {
  return (b.value ?? -1) - (a.value ?? -1);
}

function handleText(handle: string | null): string {
  if (!handle) return "";
  return handle.startsWith("@") ? handle : `@${handle}`;
}

/**
 * One row per platform (the sum of its accounts), with a nested row per
 * account when a platform has several: icon + name, a single-hue bar, the
 * number and its change. Platforms are told apart by labels, never by color.
 */
export function PlatformBreakdown({
  groups,
  metricLabel,
  format = "count",
  changeKind = "percent",
  range,
}: {
  groups: BreakdownGroup[];
  metricLabel: string;
  format?: MetricFormat;
  changeKind?: "percent" | "points";
  range: number;
}) {
  const rows: BarRow[] = [];
  for (const group of [...groups].sort(byValue)) {
    const single = group.accounts.length === 1 ? group.accounts[0] : null;
    const errors = group.accounts.filter((a) => a.error);
    rows.push({
      key: group.platform,
      label: (
        <Link href={hrefWith(`/analytics/${group.platform}`, { range })} className="rounded-md hover:underline hover:underline-offset-2">
          <PlatformLabel platform={group.platform} className="font-medium" />
          <span className="sr-only"> analytics</span>
        </Link>
      ),
      extra: group.source.live ? null : <DemoBadge reason={group.source.reason} href={demoBadgeHref(group.source)} />,
      note:
        errors.length > 0 && single
          ? `Couldn't load live numbers: ${errors[0].error}`
          : single
            ? [single.name, handleText(single.handle), group.note].filter(Boolean).join(" · ")
            : [`${group.accounts.length} accounts`, group.note].filter(Boolean).join(" · "),
      value: group.value ?? 0,
      display: formatMetric(group.value, format),
      change: group.change,
      changeKind,
    });

    if (!single) {
      for (const account of [...group.accounts].sort(byValue)) {
        rows.push({
          key: account.id,
          level: 1,
          label: (
            <Link
              href={hrefWith(`/analytics/${group.platform}`, { range, account: account.id })}
              className="min-w-0 truncate rounded-md text-sm text-ink hover:underline hover:underline-offset-2"
            >
              {account.name}
              <span className="sr-only"> on {PLATFORM_INFO[group.platform].name}</span>
            </Link>
          ),
          note: account.error ? `Couldn't load live numbers: ${account.error}` : [handleText(account.handle), account.note].filter(Boolean).join(" · "),
          value: account.value ?? 0,
          display: formatMetric(account.value, format),
          change: account.change,
          changeKind,
        });
      }
    }
  }

  return <BarList rows={rows} label={`${metricLabel} by platform and account`} />;
}
