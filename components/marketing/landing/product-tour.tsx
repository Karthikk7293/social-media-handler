import { CalendarDays, Inbox, LayoutDashboard, SquarePen } from "lucide-react";
import { ProductTourTabs, type TourPanel } from "./product-tour-tabs";
import { SectionHeading } from "./section-heading";
import { CalendarMock, ComposeMock, DashboardMock, InboxMock } from "./tour-mocks";

const ICON = "size-4 shrink-0";

/** The mocks render here, on the server; only the tab switcher ships JavaScript. */
const PANELS: TourPanel[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard className={ICON} aria-hidden />,
    title: "Know what works, on every platform",
    body: "One dashboard for every connected account, with the change against the previous period next to each number.",
    points: [
      "Followers, views, engagements and engagement rate",
      "Daily trend for 7, 30 or 90 days, per platform or per account",
      "Your best posts, ranked by engagement",
    ],
    mock: <DashboardMock />,
  },
  {
    id: "compose",
    label: "Compose",
    icon: <SquarePen className={ICON} aria-hidden />,
    title: "Write once, tailor for each platform",
    body: "Pick the accounts, write the post, then change the text for any platform that needs it. The preview shows roughly how it will look.",
    points: [
      "Character counts per platform, including X's link rules",
      "Photos, carousels, videos, Reels, Stories and Shorts",
      "Publish now, schedule it, or save a draft",
    ],
    mock: <ComposeMock />,
  },
  {
    id: "calendar",
    label: "Calendar",
    icon: <CalendarDays className={ICON} aria-hidden />,
    title: "See the whole month at a glance",
    body: "Every draft, scheduled and published post on one calendar, in your own time zone.",
    points: [
      "Status shown with an icon and a word, not colour alone",
      "Drag a draft or scheduled post to another day",
      "Open any post to edit it in the composer",
    ],
    mock: <CalendarMock />,
  },
  {
    id: "inbox",
    label: "Inbox",
    icon: <Inbox className={ICON} aria-hidden />,
    title: "Every comment and message in one list",
    body: "Comments, DMs and mentions from all your accounts arrive in one inbox. Reply from the account they were sent to.",
    points: [
      "Filter by platform, account, type or unread",
      "See the post a comment was left on",
      "Reply without opening four apps",
    ],
    mock: <InboxMock />,
  },
];

export function ProductTour() {
  return (
    <section aria-labelledby="tour-title" className="border-y border-line bg-surface">
      <div className="reveal mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <SectionHeading
          id="tour-title"
          eyebrow="Product tour"
          title="Four screens do the daily work"
          lead="Analytics, the composer, the calendar and the inbox. Click through what each one looks like, with the demo shop's sample data."
        />
        <div className="mt-12">
          <ProductTourTabs panels={PANELS} />
        </div>
      </div>
    </section>
  );
}
