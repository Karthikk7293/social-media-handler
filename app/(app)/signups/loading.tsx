import { LoadingPage, Skeleton, SkeletonCard, SkeletonPageHeader, SkeletonTable } from "@/components/ui/skeleton";

/** The shape of /signups: header, four count tiles, then the table. */
export default function SignupsLoading() {
  return (
    <LoadingPage label="Loading sign-ups…">
      <SkeletonPageHeader titleWidth="w-32" description={1} actions={["w-48"]} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-4">
            <Skeleton className="h-4 w-20 bg-surface-2" />
            <Skeleton className="mt-2 h-7 w-12" />
          </div>
        ))}
      </div>
      <SkeletonCard title="w-28" description={null} bodyClassName="p-0 pt-4">
        <SkeletonTable rows={8} cols={6} className="rounded-none border-x-0 border-b-0" />
      </SkeletonCard>
    </LoadingPage>
  );
}
