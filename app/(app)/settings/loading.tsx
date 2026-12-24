import { LoadingPage, Skeleton, SkeletonPageHeader } from "@/components/ui/skeleton";

/** The Setup page: a summary card, then one card per service with its steps and keys. */
export default function SettingsLoading() {
  return (
    <LoadingPage label="Loading the setup page…">
      <SkeletonPageHeader titleWidth="w-28" description={2} actions={["w-28"]} />

      <div className="mb-6 grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24 bg-surface-2" />
            <Skeleton className="h-4 w-40" />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Skeleton className="size-7 shrink-0 rounded-full" />
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-4 w-72 max-w-full bg-surface-2" />
                  <Skeleton className="h-3 w-40 bg-surface-2" />
                </div>
              </div>
              <Skeleton className="h-6 w-24 rounded-full bg-surface-2" />
            </div>
            <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_16rem]">
              <div className="flex flex-col gap-2 pl-5">
                <Skeleton className="h-3.5 w-11/12 bg-surface-2" />
                <Skeleton className="h-3.5 w-4/5 bg-surface-2" />
                <Skeleton className="h-3.5 w-2/3 bg-surface-2" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3.5 w-40 bg-surface-2" />
                <Skeleton className="h-3.5 w-48 bg-surface-2" />
                <Skeleton className="h-3.5 w-32 bg-surface-2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </LoadingPage>
  );
}
