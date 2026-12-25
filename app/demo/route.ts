import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { startDemo } from "@/server/auth/session";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

/**
 * "Try the demo": opens the app with sample data. Read-only, nothing is
 * saved, and it never touches a real workspace. A signed-in user just goes
 * to their dashboard.
 *
 * Link to it with a plain <a>, not <Link>: a prefetch must not start the
 * demo. Prefetches that arrive anyway are answered without the cookie.
 */
export async function GET(request: NextRequest) {
  const h = request.headers;
  if (h.get("next-router-prefetch") || h.get("purpose") === "prefetch" || h.get("sec-purpose")?.includes("prefetch")) {
    return new Response(null, { status: 204 });
  }
  if (flags.live()) {
    const viewer = await getViewer();
    if (viewer?.kind !== "user") await startDemo();
  }
  redirect("/dashboard");
}
