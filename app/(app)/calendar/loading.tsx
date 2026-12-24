import { CalendarSkeleton } from "@/components/calendar/calendar-skeleton";
import { LoadingPage, SkeletonPageHeader } from "@/components/ui/skeleton";

/**
 * The page header, then the calendar's own skeleton, which the calendar also
 * shows until it knows the viewer's time zone. So the hand-over is seamless.
 */
export default function CalendarLoading() {
  return (
    <LoadingPage label="Loading the calendar…">
      <SkeletonPageHeader titleWidth="w-36" description={2} actions={["w-32"]} />
      <CalendarSkeleton />
    </LoadingPage>
  );
}
