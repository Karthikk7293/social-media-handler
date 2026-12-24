import { LoadingPage, SkeletonCard, SkeletonFilterRow, SkeletonPageHeader, SkeletonSegmented, SkeletonTable } from "@/components/ui/skeleton";

/** Shown at once when Reports is opened from another page; filter changes keep the current report on screen. */
export default function ReportsLoading() {
  return (
    <LoadingPage label="Loading the report…">
      <SkeletonPageHeader titleWidth="w-32" description={2} actions={["w-40", "w-32"]} />
      <SkeletonFilterRow>
        <SkeletonSegmented items={[44, 110, 108, 96, 52]} />
      </SkeletonFilterRow>

      <SkeletonCard className="mb-6" title="w-24" description="w-72">
        <SkeletonTable rows={3} cols={7} />
      </SkeletonCard>

      <SkeletonCard title="w-32" description="w-40">
        <SkeletonTable rows={10} cols={9} />
      </SkeletonCard>
    </LoadingPage>
  );
}
