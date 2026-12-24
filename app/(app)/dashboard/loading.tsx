import {
  LoadingPage,
  Skeleton,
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
 * Shown at once when the dashboard is opened from another page. Changing the
 * range, account or chart metric keeps the current dashboard on screen
 * instead: those only change search params, which keep this boundary mounted.
 */
export default function DashboardLoading() {
  return (
    <LoadingPage label="Loading the dashboard…">
      <SkeletonPageHeader titleWidth="w-36" />
      <SkeletonFilterRow />

      <div className="mb-6">
        <Skeleton className="mb-3 h-5 w-28" />
        <SkeletonStatTiles />
      </div>

      <SkeletonCard className="mb-6" title="w-32" description="w-64" actions={<SkeletonSegmented size="sm" items={[52, 92, 74]} />}>
        <SkeletonChart height={260} />
      </SkeletonCard>

      <div className="grid gap-6 lg:grid-cols-5">
        <SkeletonCard className="lg:col-span-3" title="w-28" description="w-72">
          <SkeletonBars rows={4} />
        </SkeletonCard>
        <div className="flex flex-col gap-6 lg:col-span-2">
          <SkeletonCard title="w-24" description="w-48">
            <SkeletonList rows={4} />
          </SkeletonCard>
          <SkeletonCard title="w-20" description="w-64">
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-10 w-32 rounded-lg" />
              <Skeleton className="h-10 w-40 rounded-lg bg-surface-2" />
            </div>
          </SkeletonCard>
        </div>
      </div>
    </LoadingPage>
  );
}
