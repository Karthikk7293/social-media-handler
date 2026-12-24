import {
  LoadingPage,
  SkeletonBars,
  SkeletonCard,
  SkeletonChart,
  SkeletonFilterRow,
  SkeletonList,
  SkeletonPageHeader,
  SkeletonSegmented,
  SkeletonStatTiles,
} from "@/components/ui/skeleton";

/**
 * Shown at once when Analytics is opened from another page. Within Analytics
 * (range, account, and switching platform) the current page stays on screen
 * until the next one is ready, with the clicked link pulsing: search params
 * and the [platform] value don't remount this boundary.
 */
export default function AnalyticsLoading() {
  return (
    <LoadingPage label="Loading analytics…">
      <SkeletonPageHeader titleWidth="w-60" />
      <SkeletonSegmented className="mb-4" items={[118, 116, 104, 60]} />
      <SkeletonFilterRow />

      <div className="mb-6">
        <SkeletonStatTiles />
      </div>

      <SkeletonCard className="mb-6" title="w-44" description="w-64">
        <SkeletonChart height={260} />
      </SkeletonCard>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <SkeletonCard title="w-32" description="w-28">
          <SkeletonChart />
        </SkeletonCard>
        <SkeletonCard title="w-44" description="w-28">
          <SkeletonChart />
        </SkeletonCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <SkeletonCard className="lg:col-span-2" title="w-28" description="w-64">
          <SkeletonBars rows={3} icon={false} />
        </SkeletonCard>
        <SkeletonCard className="lg:col-span-3" title="w-24" description="w-48">
          <SkeletonList rows={4} />
        </SkeletonCard>
      </div>
    </LoadingPage>
  );
}
