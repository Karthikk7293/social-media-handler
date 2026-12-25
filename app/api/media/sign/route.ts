import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authorize, ForbiddenError, UnauthorizedError, type Authorized } from "@/server/auth/viewer";
import { flags } from "@/server/env";
import { createSignedUpload } from "@/server/services/media";

/**
 * Signs one browser-to-Cloudinary upload into the signed-in user's
 * workspace folder. Returns the public upload params and their signature;
 * the API secret stays here. Demo viewers get a refusal: their files stay
 * in the browser.
 */

const bodySchema = z.object({ kind: z.enum(["image", "video"]) }).strict();

const noStore = { "Cache-Control": "no-store" };

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  let auth: Authorized;
  try {
    auth = await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401, headers: noStore });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403, headers: noStore });
    }
    throw err;
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403, headers: noStore });
  }
  if (auth.demo || !flags.media()) {
    return NextResponse.json(
      { error: "Uploads are off: this workspace is in demo mode or Cloudinary isn't configured." },
      { status: 400, headers: noStore },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Say whether the file is an image or a video." }, { status: 400, headers: noStore });
  }

  return NextResponse.json(createSignedUpload(auth.scope, parsed.data.kind), { headers: noStore });
}
