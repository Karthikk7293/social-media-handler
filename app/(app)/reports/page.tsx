import type { Metadata } from "next";
import { Download } from "lucide-react";
import type { MetricTotals, PeriodSummary } from "@/lib/analytics/aggregate";
import { getReport, type AccountSeries } from "@/server/services/analytics";
import { requireViewer } from "@/server/auth/viewer";
import { formatDayLong, formatNumber, formatPercent } from "@/lib/format";
import { isPlatform, PLATFORM_INFO, PLATFORMS } from "@/lib/platforms/meta";
import { parseRange } from "@/lib/range";
import type { Platform } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { DataTable } from "@/components/analytics/data-table";
import { Delta } from "@/components/analytics/delta";
import { AnalyticsFilters } from "@/components/analytics/filters";
import { formatSigned, hrefWith } from "@/components/analytics/format";
import { PrintButton } from "@/components/analytics/print-button";
import { formatPeriod } from "@/components/analytics/range-picker";
import { SegmentedLinks } from "@/components/analytics/segmented-links";

export const metadata: Metadata = { title: "Reports" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function handleText(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

const SUMMARY_HEAD = ["Account", "Followers at start", "Followers at end", "Change", "Views", "Engagements", "Engagement rate", "Posts"];

function summaryCells(totals: MetricTotals, summary: PeriodSummary) {
  return [
    formatNumber(totals.followersStart),
    formatNumber(totals.followersEnd),
    formatSigned(totals.followersChange),
    <span key="views" className="inline-flex flex-col items-end">
      {formatNumber(totals.views)}
      <Delta change={summary.changes.views} className="text-xs" />
    </span>,
    <span key="engagements" className="inline-flex flex-col items-end">
      {formatNumber(totals.engagements)}
      <Delta change={summary.changes.engagements} className="text-xs" />
    </span>,
    formatPercent(totals.engagementRate, 2),
    formatNumber(totals.postsPublished),
  ];
}

function AccountCell({ series }: { series: AccountSeries }) {
  const { account, source } = series;
  return (
    <span className="flex items-center gap-2">
      <PlatformIcon platform={account.platform} size={18} />
      <span className="flex min-w-0 flex-col">
        <span className="flex flex-wrap items-center gap-1.5">
          {account.name}
          {source.live ? null : <DemoBadge reason={source.reason} href={source.href} />}
        </span>
        <span className="text-xs text-ink-2">{[PLATFORM_INFO[account.platform].name, handleText(account.handle)].filter(Boolean).join(" · ")}</span>
      </span>
    </span>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireViewer();
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const platformParam = first(sp.platform);
  const scope: Platform | "all" = isPlatform(platformParam) ? platformParam : "all";
  const report = await getReport(range, scope, first(sp.account) ?? null);
  const accountId = report.account?.id ?? null;

  const series = report.groups.flatMap((g) => g.accounts);
  const scopeLabel = report.account
    ? `${report.account.name} on ${PLATFORM_INFO[report.account.platform].name}`
    : scope === "all"
      ? "All accounts"
      : `All ${PLATFORM_INFO[scope].name} accounts`;
  const demoSources = report.groups.filter((g) => !g.source.live).map((g) => g.source);
  // One reason (and link) when every demo platform has the same one; otherwise the general next step.
  const oneReason = demoSources.length > 0 && new Set(demoSources.map((s) => s.reason)).size === 1;
  const mixBadge =
    report.mix === "demo" ? (
      <DemoBadge
        reason={oneReason ? demoSources[0].reason : "Demo data. Connect your accounts to report real numbers."}
        href={oneReason ? demoSources[0].href : "/accounts?connect=1"}
      />
    ) : report.mix === "mixed" ? (
      <Badge tone="warn">Live + demo</Badge>
    ) : null;

  const csvHref = hrefWith("/api/reports/export", { range, platform: scope, account: accountId ?? undefined });
  const scopeParam = scope === "all" ? undefined : scope;

  const summaryRows = series.map((s) => [<AccountCell key={s.account.id} series={s} />, ...summaryCells(s.summary.totals, s.summary)]);
  if (series.length > 1) {
    summaryRows.push([
      <strong key="total" className="font-semibold">
        Total
      </strong>,
      ...summaryCells(report.summary.totals, report.summary).map((cell, i) => (
        <strong key={i} className="font-semibold">
          {cell}
        </strong>
      )),
    ]);
  }

  const dailyRows = report.current.map((d) => [
    formatDayLong(d.date),
    formatNumber(d.followers),
    formatNumber(d.views),
    formatNumber(d.engagements),
    formatPercent(d.views > 0 ? d.engagements / d.views : null, 2),
    formatNumber(d.likes),
    formatNumber(d.comments),
    formatNumber(d.shares),
    formatNumber(d.postsPublished),
  ]);

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${scopeLabel} · ${formatPeriod(report.period)}. Download the daily numbers as CSV, or print the report and save it as a PDF.`}
        actions={
          <>
            <a href={csvHref} download className={buttonClass("secondary")}>
              <Download aria-hidden className="size-4" />
              Download CSV
            </a>
            <PrintButton />
          </>
        }
      />

      <AnalyticsFilters
        path="/reports"
        range={range}
        period={report.period}
        accounts={report.accountOptions}
        accountId={accountId}
        params={{ platform: scopeParam }}
      >
        <SegmentedLinks
          label="Platform"
          options={[
            { href: hrefWith("/reports", { range }), label: "All", active: scope === "all" },
            ...PLATFORMS.map((p) => ({
              href: hrefWith("/reports", { range, platform: p }),
              label: PLATFORM_INFO[p].name,
              active: scope === p,
              platform: p,
            })),
          ]}
        />
      </AnalyticsFilters>

      <p className="mb-4 hidden text-xs text-ink-2 print:block">
        Generated {formatDayLong(report.generatedAt.slice(0, 10))} by Social Media Handler. Changes compare with the previous {range} days.
      </p>

      <Card className="mb-6 print:break-inside-avoid">
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              Summary
              {mixBadge}
            </span>
          }
          description={
            report.mix === "mixed"
              ? `Includes demo numbers for ${report.demoPlatforms.map((p) => PLATFORM_INFO[p].name).join(", ")}. Changes compare with the previous ${range} days.`
              : `Changes compare with the previous ${range} days.`
          }
        />
        <CardBody>
          <DataTable caption={`Summary, ${scopeLabel}, ${formatPeriod(report.period)}`} head={SUMMARY_HEAD} rows={summaryRows} className="print:overflow-visible" />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              Daily numbers
              {mixBadge}
            </span>
          }
          description={series.length > 1 ? "Every account in this report, added together per day." : "One row per day."}
        />
        <CardBody>
          <DataTable
            caption={`Daily numbers, ${scopeLabel}, ${formatPeriod(report.period)}`}
            head={["Date", "Followers", "Views", "Engagements", "Engagement rate", "Likes", "Comments", "Shares", "Posts"]}
            rows={dailyRows}
            className="max-h-[36rem] print:max-h-none print:overflow-visible"
          />
        </CardBody>
      </Card>
    </>
  );
}
