import { LoadingPage, Skeleton, SkeletonPageHeader } from "@/components/ui/skeleton";

/** Billing: the current plan and the Pro card side by side, then the small print. */
export default function BillingLoading() {
  return (
    <LoadingPage label="Loading billing…">
      <SkeletonPageHeader titleWidth="w-28" description={1} actions={["w-36"]} />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-56 max-w-full bg-surface-2" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full bg-surface-2" />
          </div>
          <Skeleton className="mt-6 h-9 w-24" />
          <Skeleton className="mt-4 h-4 w-3/4 bg-surface-2" />
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-1.5 h-4 w-64 max-w-full bg-surface-2" />
          <div className="mt-6 flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-4 w-2/3 bg-surface-2" />
            ))}
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Skeleton className="h-20 rounded-lg bg-surface-2" />
            <Skeleton className="h-20 rounded-lg bg-surface-2" />
          </div>
          <Skeleton className="mt-4 h-10 w-40 rounded-lg" />
        </div>
      </div>
      <Skeleton className="mt-6 h-4 w-full max-w-3xl bg-surface-2" />
    </LoadingPage>
  );
}
