import { redirect } from "next/navigation";

/** /analytics has no page of its own: open the first platform. */
export default function AnalyticsIndex() {
  redirect("/analytics/instagram");
}
