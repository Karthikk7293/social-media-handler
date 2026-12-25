import { redirect } from "next/navigation";
import { requireViewer } from "@/server/auth/viewer";

/** /analytics has no page of its own: open the first platform. */
export default async function AnalyticsIndex() {
  await requireViewer();
  redirect("/analytics/instagram");
}
