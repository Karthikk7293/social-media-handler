import "server-only";
import { cookies } from "next/headers";
import { config } from "../env";
import { SESSION_DAYS, cookieNames, signSession, verifySession, type SessionClaims } from "./token";

/**
 * The cookies: the signed session, and the "Try the demo" marker. Only
 * server/auth uses this; everything else asks server/auth/viewer.ts who is
 * calling.
 */

const secure = () => process.env.NODE_ENV === "production";

export async function readSessionClaims(): Promise<SessionClaims | null> {
  const jar = await cookies();
  return verifySession(jar.get(cookieNames().session)?.value, config().authSecret);
}

export async function startSession(claims: SessionClaims): Promise<void> {
  const secret = config().authSecret;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const jar = await cookies();
  jar.set(cookieNames().session, await signSession(claims, secret), {
    httpOnly: true,
    secure: secure(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  // A signed-in person is never also a demo visitor.
  jar.delete(cookieNames().demo);
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(cookieNames().session);
}

/** "Try the demo": grants sample data only, so it needs no signature. */
export async function hasDemoCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.get(cookieNames().demo)?.value === "1";
}

export async function startDemo(): Promise<void> {
  const jar = await cookies();
  jar.set(cookieNames().demo, "1", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 86_400 });
}

export async function endDemo(): Promise<void> {
  const jar = await cookies();
  jar.delete(cookieNames().demo);
}
