import { bucketize, comparisonLabel, type DayPoint, type PeriodSummary } from "@/lib/analytics/aggregate";
import { formatCompact, formatPercent } from "@/lib/format";
import type { RangeDays } from "@/lib/range";
import { formatSigned } from "./format";
import { StatTile, StatTiles } from "./stat-tile";

/** Sparkline points per period. */
const BUCKETS = 12;

function rates(series: readonly DayPoint[]): (number | null)[] {
  const views = bucketize(
    series.map((d) => d.views),
    BUCKETS,
    "sum",
  );
  const engagements = bucketize(
    series.map((d) => d.engagements),
    BUCKETS,
    "sum",
  );
  return views.map((v, i) => (v && v > 0 && engagements[i] !== null ? (engagements[i] as number) / v : null));
}

/** The four headline numbers: followers, views, engagements and engagement rate, each against the previous period. */
export function SummaryTiles({
  current,
  previous,
  summary,
  range,
  followerLabel = "Followers",
  viewLabel = "Views",
  label,
}: {
  current: readonly DayPoint[];
  previous: readonly DayPoint[];
  summary: PeriodSummary;
  range: RangeDays;
  /** "Subscribers" on YouTube. */
  followerLabel?: string;
  /** "Impressions" on X. */
  viewLabel?: string;
  label?: string;
}) {
  const { totals, changes } = summary;
  const comparison = comparisonLabel(range);
  const spark = (metric: "views" | "engagements") => ({
    previous: bucketize(
      previous.map((d) => d[metric]),
      BUCKETS,
      "sum",
    ),
    current: bucketize(
      current.map((d) => d[metric]),
      BUCKETS,
      "sum",
    ),
  });

  return (
    <StatTiles label={label}>
      <StatTile
        label={followerLabel}
        value={formatCompact(totals.followersEnd)}
        change={changes.followers}
        comparison={`vs ${range} days ago`}
        note={totals.followersChange !== null ? `${formatSigned(totals.followersChange)} in ${range} days` : undefined}
        spark={{
          previous: bucketize(
            previous.map((d) => d.followers),
            BUCKETS,
            "last",
          ),
          current: bucketize(
            current.map((d) => d.followers),
            BUCKETS,
            "last",
          ),
        }}
      />
      <StatTile label={viewLabel} value={formatCompact(totals.views)} change={changes.views} comparison={comparison} spark={spark("views")} />
      <StatTile
        label="Engagements"
        value={formatCompact(totals.engagements)}
        change={changes.engagements}
        comparison={comparison}
        spark={spark("engagements")}
      />
      <StatTile
        label="Engagement rate"
        value={formatPercent(totals.engagementRate)}
        change={changes.engagementRate}
        changeKind="points"
        comparison={comparison}
        note="Engagements per view"
        spark={{ previous: rates(previous), current: rates(current) }}
      />
    </StatTiles>
  );
}
