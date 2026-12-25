import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/viewer";

/** /analytics has no page of its own: open the first platform. */
export default async function AnalyticsIndex() {
  await requireUser();
  redirect("/analytics/instagram");
}
