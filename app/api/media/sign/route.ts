import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authorize, UnauthorizedError } from "@/server/auth/session";
import { flags } from "@/server/env";
import { createSignedUpload } from "@/server/services/media";

/**
 * Signs one browser-to-Cloudinary upload. Returns the public upload params
 * and their signature; the API secret stays here.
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
  let demo: boolean;
  try {
    ({ demo } = await authorize());
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401, headers: noStore });
    }
    throw err;
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403, headers: noStore });
  }
  if (demo || !flags.media()) {
    return NextResponse.json(
      { error: "Uploads are off: this workspace is in demo mode or Cloudinary isn't configured." },
      { status: 400, headers: noStore },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Say whether the file is an image or a video." }, { status: 400, headers: noStore });
  }

  return NextResponse.json(createSignedUpload(parsed.data.kind), { headers: noStore });
}
