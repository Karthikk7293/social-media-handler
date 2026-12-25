import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, SquarePen } from "lucide-react";
import { pointsFor, type PeriodSummary, type SourceInfo } from "@/lib/analytics/aggregate";
import { getOverview, getTopPosts, type PlatformGroup } from "@/server/services/analytics";
import { requireViewer } from "@/server/auth/viewer";
import { formatCompact, formatPercent } from "@/lib/format";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { parseRange } from "@/lib/range";
import type { AccountId } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { AnalyticsFilters } from "@/components/analytics/filters";
import { hrefWith } from "@/components/analytics/format";
import { MetricChart } from "@/components/analytics/metric-chart";
import { PlatformBreakdown, type BreakdownGroup } from "@/components/analytics/platform-breakdown";
import { formatPeriod } from "@/components/analytics/range-picker";
import { SegmentedLinks } from "@/components/analytics/segmented-links";
import { SummaryTiles } from "@/components/analytics/summary-tiles";
import { TopPostsList, TopPostsSkeleton } from "@/components/analytics/top-posts";

export const metadata: Metadata = { title: "Dashboard" };

const METRICS = {
  views: { label: "Views", chartTitle: "Views per day", variant: "area" },
  engagements: { label: "Engagements", chartTitle: "Engagements per day", variant: "area" },
  followers: { label: "Followers", chartTitle: "Followers", variant: "line" },
} as const;
type MetricKey = keyof typeof METRICS;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseMetric(value: string | undefined): MetricKey {
  return value === "engagements" || value === "followers" ? value : "views";
}

/** One badge text for several demo platforms. */
function demoReason(sources: SourceInfo[]): { reason: string; href: string } {
  const reasons = new Set(sources.map((s) => s.reason));
  if (reasons.size === 1) return { reason: sources[0].reason, href: sources[0].href };
  return { reason: "Demo data. Connect your accounts on the Accounts page to see real numbers.", href: "/accounts?connect=1" };
}

function metricValue(summary: PeriodSummary, metric: MetricKey): { value: number | null; change: number | null } {
  if (metric === "followers") return { value: summary.totals.followersEnd, change: summary.changes.followers };
  return { value: summary.totals[metric], change: summary.changes[metric] };
}

function breakdownNote(summary: PeriodSummary, group: PlatformGroup, metric: MetricKey): string {
  const info = PLATFORM_INFO[group.platform];
  const { totals } = summary;
  const lead = metric === "followers" ? `${formatCompact(totals.views)} ${info.viewNoun}` : `${formatCompact(totals.followersEnd)} ${info.followerNoun}`;
  return `${lead} · ${formatPercent(totals.engagementRate)} engagement`;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireViewer();
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const metric = parseMetric(first(sp.metric));
  const overview = await getOverview(range, first(sp.account) ?? null);
  const accountId = overview.account?.id ?? null;
  const m = METRICS[metric];

  const sources = overview.groups.map((g) => g.source);
  const demo = demoReason(sources.filter((s) => !s.live));
  const demoNames = overview.demoPlatforms.map((p) => PLATFORM_INFO[p].name).join(", ");
  const mixBadge =
    overview.mix === "demo" ? (
      <DemoBadge reason={demo.reason} href={demo.href} />
    ) : overview.mix === "mixed" ? (
      <Badge tone="warn">Live + demo</Badge>
    ) : null;

  const scopeLabel = overview.account ? `${overview.account.name} on ${PLATFORM_INFO[overview.account.platform].name}` : "All accounts";
  const keep = { metric: metric === "views" ? undefined : metric, account: accountId ?? undefined };

  const groups: BreakdownGroup[] = overview.groups.map((g) => ({
    platform: g.platform,
    source: g.source,
    ...metricValue(g.summary, metric),
    note: breakdownNote(g.summary, g, metric),
    accounts: g.accounts.map((a) => ({
      id: a.account.id,
      name: a.account.name,
      handle: a.account.handle,
      error: a.error,
      ...metricValue(a.summary, metric),
      note: breakdownNote(a.summary, g, metric),
    })),
  }));

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          overview.account
            ? `How ${scopeLabel} did over the last ${range} days.`
            : `How your accounts did over the last ${range} days, added together.`
        }
      />

      <AnalyticsFilters
        path="/dashboard"
        range={range}
        period={overview.period}
        accounts={overview.accountOptions}
        accountId={accountId}
        params={{ metric: keep.metric }}
      />

      <section aria-labelledby="totals-heading" className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id="totals-heading" className="text-sm font-semibold text-ink">
            {scopeLabel}
          </h2>
          {mixBadge}
          {overview.mix === "mixed" ? (
            <p className="w-full text-xs text-ink-2 sm:w-auto">
              These totals include demo numbers for {demoNames}.{" "}
              <Link href={demo.href} className="font-medium text-accent-text underline underline-offset-2">
                Make them live
              </Link>
            </p>
          ) : null}
        </div>
        <SummaryTiles current={overview.current} previous={overview.previous} summary={overview.summary} range={range} label={`${scopeLabel} totals`} />
      </section>

      <Card className="mb-6">
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {m.chartTitle}
              {mixBadge}
            </span>
          }
          description={`${scopeLabel} · ${formatPeriod(overview.period)}`}
          actions={
            <SegmentedLinks
              label="Chart metric"
              size="sm"
              options={(Object.keys(METRICS) as MetricKey[]).map((key) => ({
                href: hrefWith("/dashboard", { range, account: keep.account, metric: key === "views" ? undefined : key }),
                label: METRICS[key].label,
                active: key === metric,
              }))}
            />
          }
        />
        <CardBody>
          <MetricChart
            points={pointsFor(overview.current, metric)}
            seriesLabel={m.label}
            title={`${m.chartTitle}, ${scopeLabel}`}
            variant={m.variant}
            height={260}
          />
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="By platform" description={`${m.label}, last ${range} days, with the change from the ${range} days before`} />
          <CardBody>
            <PlatformBreakdown groups={groups} metricLabel={m.label} range={range} />
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  Top posts
                  {overview.mix === "demo" ? <DemoBadge reason={demo.reason} href={demo.href} /> : null}
                </span>
              }
              description="Most engagement in recent weeks"
            />
            <CardBody>
              <Suspense fallback={<TopPostsSkeleton />}>
                <TopPosts accountId={accountId} markDemo={overview.mix === "mixed"} />
              </Suspense>
            </CardBody>
          </Card>

          <Card className="no-print">
            <CardHeader title="Next up" description="Keep the calendar full: plan the next posts while these numbers are fresh." />
            <CardBody className="flex flex-wrap gap-2">
              <ButtonLink href="/compose">
                <SquarePen aria-hidden className="size-4" />
                Write a post
              </ButtonLink>
              <ButtonLink href="/calendar" variant="secondary">
                <CalendarDays aria-hidden className="size-4" />
                Open the calendar
              </ButtonLink>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

async function TopPosts({ accountId, markDemo }: { accountId: AccountId | null; markDemo: boolean }) {
  const result = await getTopPosts("all", accountId);
  const severalAccounts = Object.keys(result.accountNames).length > 1;
  return (
    <TopPostsList
      posts={result.posts}
      errors={result.errors}
      demoAccounts={result.demoAccounts}
      markDemo={markDemo}
      accountNames={severalAccounts ? result.accountNames : undefined}
    />
  );
}
