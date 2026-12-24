import { LoadingPage, Skeleton, SkeletonPageHeader } from "@/components/ui/skeleton";

/** Shown at once when Posts is opened from another page; the status tabs keep the current list on screen. */
export default function PostsLoading() {
  return (
    <LoadingPage label="Loading your posts…">
      <SkeletonPageHeader titleWidth="w-24" actions={["w-32"]} />

      <div className="mb-4 flex gap-1 overflow-hidden border-b border-line">
        {[56, 104, 84, 104, 80].map((width, i) => (
          <div key={i} className="px-3 py-2.5" style={{ width }}>
            <Skeleton className={i === 0 ? "h-5 w-full" : "h-5 w-full bg-surface-2"} />
          </div>
        ))}
      </div>

      <div className="divide-y divide-line rounded-xl border border-line bg-surface">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
            <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
              <Skeleton className="size-14 shrink-0 rounded-lg sm:size-16" />
              <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
                <Skeleton className="h-4 w-24 rounded-full bg-surface-2" />
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-2/3" />
                <div className="mt-1 flex gap-3">
                  <Skeleton className="h-3 w-28 bg-surface-2" />
                  <Skeleton className="h-3 w-24 bg-surface-2" />
                </div>
              </div>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <Skeleton className="h-8 w-16 rounded-lg bg-surface-2" />
              <Skeleton className="h-8 w-20 rounded-lg bg-surface-2" />
            </div>
          </div>
        ))}
      </div>
    </LoadingPage>
  );
}
