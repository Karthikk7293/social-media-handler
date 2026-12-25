import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";
import { comparisonLabel, pointsFor } from "@/lib/analytics/aggregate";
import { getPlatformAnalytics, getTopPosts } from "@/server/services/analytics";
import { formatCompact, formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { isPlatform, PLATFORM_INFO, PLATFORMS } from "@/lib/platforms/meta";
import { parseRange } from "@/lib/range";
import type { AccountId, Platform } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { BarList, type BarRow } from "@/components/analytics/bar-list";
import { Delta } from "@/components/analytics/delta";
import { AnalyticsFilters } from "@/components/analytics/filters";
import { hrefWith } from "@/components/analytics/format";
import { MetricChart } from "@/components/analytics/metric-chart";
import { demoBadgeHref } from "@/components/analytics/platform-breakdown";
import { formatPeriod } from "@/components/analytics/range-picker";
import { SegmentedLinks } from "@/components/analytics/segmented-links";
import { SummaryTiles } from "@/components/analytics/summary-tiles";
import { TopPostsList, TopPostsSkeleton } from "@/components/analytics/top-posts";

type Params = Promise<{ platform: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function handleText(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

/** What X calls comments and shares. */
function interactionNouns(platform: Platform) {
  return platform === "x" ? { comments: "Replies", shares: "Reposts" } : { comments: "Comments", shares: "Shares" };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { platform } = await params;
  return { title: isPlatform(platform) ? `${PLATFORM_INFO[platform].name} analytics` : "Analytics" };
}

export default async function PlatformAnalyticsPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { platform } = await params;
  if (!isPlatform(platform)) notFound();
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const data = await getPlatformAnalytics(platform, range, first(sp.account) ?? null);

  const info = PLATFORM_INFO[platform];
  const path = `/analytics/${platform}`;
  const accountId = data.account?.id ?? null;
  const accounts = data.groups[0]?.accounts ?? [];
  const { totals, changes } = data.summary;
  const followerLabel = capitalize(info.followerNoun);
  const viewLabel = capitalize(info.viewNoun);
  const scopeLabel = data.account ? data.account.name : accounts.length > 1 ? `All ${info.name} accounts` : (accounts[0]?.account.name ?? info.name);
  const badge = data.source.live ? null : <DemoBadge reason={data.source.reason} href={demoBadgeHref(data.source)} />;

  const errors = accounts.filter((a) => a.error);
  const allEmpty = data.source.live && accounts.length > 0 && accounts.every((a) => a.empty);
  const lastSynced = accounts
    .map((a) => a.account.lastSyncedAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);

  const nouns = interactionNouns(platform);
  const other = Math.max(0, totals.engagements - totals.likes - totals.comments - totals.shares);
  const share = (value: number) => (totals.engagements > 0 ? `${formatPercent(value / totals.engagements)} of engagements` : undefined);
  const interactionRows: BarRow[] = [
    { key: "likes", label: "Likes", value: totals.likes, change: changes.likes },
    { key: "comments", label: nouns.comments, value: totals.comments, change: changes.comments },
    { key: "shares", label: nouns.shares, value: totals.shares, change: changes.shares },
  ].map((r) => ({ ...r, label: <span className="text-sm text-ink">{r.label}</span>, display: formatCompact(r.value), note: share(r.value) }));
  if (other > 0) {
    // The rest of the platform's interaction total (saves, clicks, bookmarks); it has no change of its own.
    interactionRows.push({
      key: "other",
      label: <span className="text-sm text-ink">{platform === "instagram" ? "Saves and other" : "Other interactions"}</span>,
      value: other,
      display: formatCompact(other),
      note: share(other),
    });
  }

  const subtitle = [
    data.account ? handleText(data.account.handle) : accounts.length > 1 ? `${accounts.length} accounts combined` : handleText(accounts[0]?.account.handle ?? null),
    data.source.live && lastSynced ? `synced ${formatRelative(lastSynced)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <PageHeader title={`${info.name} analytics`} badge={badge} description={subtitle || undefined} />

      <SegmentedLinks
        label="Platform"
        className="no-print mb-4"
        options={PLATFORMS.map((p) => ({
          href: hrefWith(`/analytics/${p}`, { range }),
          label: PLATFORM_INFO[p].name,
          active: p === platform,
          platform: p,
        }))}
      />

      <AnalyticsFilters path={path} range={range} period={data.period} accounts={data.accountOptions} accountId={accountId} />

      {errors.length > 0 ? (
        <div role="alert" className="mb-6 flex flex-col gap-1 rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          {errors.map((a) => (
            <p key={a.account.id} className="flex items-start gap-2">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                Couldn&apos;t load live numbers for {a.account.name}: {a.error}
              </span>
            </p>
          ))}
        </div>
      ) : null}

      {allEmpty ? (
        <div role="status" className="mb-6 flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          <RefreshCw aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            No {info.name} numbers have been synced for these days yet. The first sync pulls the last 90 days, and a sync runs every
            night.
          </span>
        </div>
      ) : null}

      <section aria-label={`${scopeLabel} totals`} className="mb-6">
        <SummaryTiles
          current={data.current}
          previous={data.previous}
          summary={data.summary}
          range={range}
          followerLabel={followerLabel}
          viewLabel={viewLabel}
          label={`${scopeLabel} totals`}
        />
      </section>

      <Card className="mb-6">
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {followerLabel} over time
              {badge}
            </span>
          }
          description={`${scopeLabel} · ${formatPeriod(data.period)}`}
        />
        <CardBody>
          <MetricChart
            points={pointsFor(data.current, "followers")}
            seriesLabel={followerLabel}
            title={`${followerLabel} over time, ${scopeLabel}`}
            variant="line"
            height={260}
          />
        </CardBody>
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                {viewLabel} per day
                {badge}
              </span>
            }
            description={`${formatCompact(totals.views)} in ${range} days`}
          />
          <CardBody>
            <MetricChart points={pointsFor(data.current, "views")} seriesLabel={viewLabel} title={`${viewLabel} per day, ${scopeLabel}`} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                Engagements per day
                {badge}
              </span>
            }
            description={`${formatCompact(totals.engagements)} in ${range} days`}
          />
          <CardBody>
            <MetricChart
              points={pointsFor(data.current, "engagements")}
              seriesLabel="Engagements"
              title={`Engagements per day, ${scopeLabel}`}
            />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                Interactions
                {badge}
              </span>
            }
            description={`${formatNumber(totals.engagements)} engagements by type; changes ${comparisonLabel(range)}`}
          />
          <CardBody>
            <BarList rows={interactionRows} label="Interactions by type" />
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-ink-2">Posts published</dt>
                <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold text-ink">{formatNumber(totals.postsPublished)}</span>
                  <Delta change={changes.postsPublished} className="text-xs" />
                </dd>
              </div>
              {totals.reach !== null ? (
                <div>
                  <dt className="text-ink-2">Reach</dt>
                  <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold text-ink">{formatCompact(totals.reach)}</span>
                    <Delta change={changes.reach} className="text-xs" />
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardBody>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                Top posts
                {badge}
              </span>
            }
            description="Most engagement in recent weeks"
          />
          <CardBody>
            <Suspense fallback={<TopPostsSkeleton />}>
              <TopPosts platform={platform} accountId={accountId} />
            </Suspense>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

async function TopPosts({ platform, accountId }: { platform: Platform; accountId: AccountId | null }) {
  const result = await getTopPosts(platform, accountId);
  const severalAccounts = Object.keys(result.accountNames).length > 1;
  return (
    <TopPostsList
      posts={result.posts}
      errors={result.errors}
      demoAccounts={result.demoAccounts}
      accountNames={severalAccounts ? result.accountNames : undefined}
    />
  );
}
