import { Card } from "@/components/ui/card";

/** Shown during the server render and hydration, before the local-time calendar draws. */
export function CalendarSkeleton() {
  return (
    <Card className="p-4 sm:p-5" aria-busy="true">
      <span className="sr-only">Loading the calendar</span>
      <div aria-hidden className="animate-pulse">
        <div className="flex items-center justify-between gap-3">
          <div className="h-6 w-40 rounded-md bg-surface-2" />
          <div className="flex gap-1.5">
            <div className="h-8 w-9 rounded-lg bg-surface-2" />
            <div className="h-8 w-16 rounded-lg bg-surface-2" />
            <div className="h-8 w-9 rounded-lg bg-surface-2" />
          </div>
        </div>
        <div className="mt-5 hidden grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid">
          {Array.from({ length: 35 }, (_, i) => (
            <div key={i} className="h-28 bg-surface" />
          ))}
        </div>
        <div className="mt-5 flex flex-col gap-3 md:hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-20 rounded-lg bg-surface-2" />
          ))}
        </div>
      </div>
    </Card>
  );
}
