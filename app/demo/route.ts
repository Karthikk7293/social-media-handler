import { redirect } from "next/navigation";
import { startDemo } from "@/server/auth/session";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

/**
 * "Try the demo": opens the app with sample data. Read-only, nothing is
 * saved, and it never touches a real workspace. A signed-in user just goes
 * to their dashboard.
 */
export async function GET() {
  if (flags.live()) {
    const viewer = await getViewer();
    if (viewer?.kind !== "user") await startDemo();
  }
  redirect("/dashboard");
}
