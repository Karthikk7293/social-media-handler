/** Skeleton while the inbox fetches every live account (each has up to 12 seconds). */
export default function InboxLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading your inbox…</p>
      <div aria-hidden className="animate-pulse">
        <div className="mb-6">
          <div className="h-8 w-32 rounded-lg bg-surface-3" />
          <div className="mt-2 h-4 w-full max-w-xl rounded bg-surface-2" />
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-9 w-28 rounded-full bg-surface-2" />
          ))}
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="h-9 w-72 rounded-lg bg-surface-2" />
          <div className="h-5 w-24 rounded bg-surface-2" />
          <div className="h-10 w-full rounded-lg bg-surface-2 sm:ml-auto sm:w-72" />
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-surface lg:grid lg:h-[calc(100dvh-19rem)] lg:min-h-[34rem] lg:grid-cols-[minmax(19rem,26rem)_minmax(0,1fr)]">
          <div className="divide-y divide-line lg:border-r lg:border-line">
            <div className="h-12" />
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="flex gap-3 px-4 py-3.5">
                <div className="size-10 shrink-0 rounded-full bg-surface-3" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="h-3.5 w-2/5 rounded bg-surface-3" />
                  <div className="h-3 w-3/5 rounded bg-surface-2" />
                  <div className="h-3 w-full rounded bg-surface-2" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden flex-col gap-4 p-6 lg:flex">
            <div className="h-11 w-1/3 rounded-lg bg-surface-3" />
            <div className="h-16 w-2/3 rounded-2xl bg-surface-2" />
            <div className="ml-auto h-12 w-1/2 rounded-2xl bg-surface-2" />
          </div>
        </div>
      </div>
    </div>
  );
}
