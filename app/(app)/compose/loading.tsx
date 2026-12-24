import { LoadingPage, Skeleton, SkeletonCard, SkeletonPageHeader } from "@/components/ui/skeleton";

/** The composer's shape: the form on the left, the previews on the right. */
export default function ComposeLoading() {
  return (
    <LoadingPage label="Loading the composer…">
      <SkeletonPageHeader titleWidth="w-36" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <SkeletonCard title="w-20" description={null}>
            <div className="flex flex-col gap-3">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex w-36 shrink-0 items-center gap-2">
                    <Skeleton className="size-5 rounded-md" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Skeleton className="h-11 w-40 rounded-lg bg-surface-2" />
                    {i % 2 === 0 ? <Skeleton className="h-11 w-36 rounded-lg bg-surface-2" /> : null}
                  </div>
                </div>
              ))}
            </div>
          </SkeletonCard>

          <SkeletonCard title="w-16" description={null}>
            <Skeleton className="h-44 w-full rounded-lg bg-surface-2" />
            <div className="mt-3 flex justify-between">
              <Skeleton className="h-4 w-40 bg-surface-2" />
              <Skeleton className="h-4 w-16 bg-surface-2" />
            </div>
          </SkeletonCard>

          <SkeletonCard title="w-24" description="w-64">
            <Skeleton className="h-28 w-full rounded-lg border border-dashed border-line bg-surface-2" />
          </SkeletonCard>

          <SkeletonCard title="w-28" description="w-56">
            <div className="flex flex-wrap items-center gap-3">
              <Skeleton className="h-10 w-56 rounded-lg bg-surface-2" />
              <Skeleton className="ml-auto h-10 w-28 rounded-lg bg-surface-2" />
              <Skeleton className="h-10 w-32 rounded-lg" />
            </div>
          </SkeletonCard>
        </div>

        <SkeletonCard title="w-24" description="w-40" className="self-start">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="aspect-square w-full rounded-lg bg-surface-2" />
            <Skeleton className="h-3.5 w-4/5 bg-surface-2" />
            <Skeleton className="h-3.5 w-3/5 bg-surface-2" />
          </div>
        </SkeletonCard>
      </div>
    </LoadingPage>
  );
}
