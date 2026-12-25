import { LoadingPage, Skeleton, SkeletonPageHeader } from "@/components/ui/skeleton";

/** Workspace & privacy: account, workspace name, sign out everywhere, delete. */
export default function SettingsLoading() {
  return (
    <LoadingPage label="Loading workspace settings…">
      <SkeletonPageHeader titleWidth="w-56" description={1} />
      <div className="flex max-w-3xl flex-col gap-6">
        {[2, 1, 1, 3].map((lines, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="mt-1.5 h-4 w-72 max-w-full bg-surface-2" />
            <div className="mt-5 flex flex-col gap-2">
              {Array.from({ length: lines }, (_, n) => (
                <Skeleton key={n} className="h-4 w-2/3 bg-surface-2" />
              ))}
            </div>
            <Skeleton className="mt-4 h-10 w-40 rounded-lg" />
          </div>
        ))}
      </div>
    </LoadingPage>
  );
}
