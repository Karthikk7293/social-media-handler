import { NextResponse, type NextRequest } from "next/server";
import { googleSignInUrl } from "@/server/auth/google";
import { beginOAuth, safeReturnTo } from "@/server/auth/oauth-state";
import { appUrl, flags } from "@/server/env";

/** Starts Google sign-in. */
export async function GET(request: NextRequest) {
  if (!flags.live()) return NextResponse.redirect(new URL("/dashboard", request.url));

  const next = safeReturnTo(request.nextUrl.searchParams.get("next"));

  // The state cookie must live on the same host as the callback, so start
  // the flow on the public URL even when this request came from a preview URL.
  const publicOrigin = new URL(appUrl()).origin;
  if (request.nextUrl.origin !== publicOrigin) {
    const onPublicHost = new URL("/api/auth/google", publicOrigin);
    onPublicHost.searchParams.set("next", next);
    return NextResponse.redirect(onPublicHost);
  }

  const { state, codeChallenge } = await beginOAuth("signin", { pkce: true, returnTo: next });
  return NextResponse.redirect(googleSignInUrl(state, codeChallenge as string));
}
