import { LoadingPage, Skeleton, SkeletonPageHeader } from "@/components/ui/skeleton";

/** Four platform cards, each with a couple of account rows, like the Accounts page. */
export default function AccountsLoading() {
  return (
    <LoadingPage label="Loading your accounts…">
      <SkeletonPageHeader titleWidth="w-36" description={2} actions={["w-28", "w-36"]} />

      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, card) => (
          <div key={card} className="flex flex-col rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-7 rounded-lg" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-20 rounded-full bg-surface-2" />
              </div>
              <Skeleton className="h-8 w-36 rounded-lg bg-surface-2" />
            </div>
            <div className="flex flex-1 flex-col divide-y divide-line p-5">
              {Array.from({ length: card % 2 === 0 ? 2 : 1 }, (_, row) => (
                <div key={row} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <Skeleton className="size-10 shrink-0 rounded-full" />
                    <div className="flex flex-col gap-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-56 bg-surface-2" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Skeleton className="h-8 w-24 rounded-lg bg-surface-2" />
                    <Skeleton className="h-8 w-28 rounded-lg bg-surface-2" />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2 border-t border-line px-5 py-3.5">
              <Skeleton className="h-3 w-4/5 bg-surface-2" />
              <Skeleton className="h-3 w-3/5 bg-surface-2" />
            </div>
          </div>
        ))}
      </div>
    </LoadingPage>
  );
}
