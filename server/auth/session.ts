import "server-only";
import { cookies } from "next/headers";
import { config } from "../env";
import { SESSION_DAYS, cookieNames, signSession, verifySession, type SessionClaims } from "./token";

/**
 * The signed session cookie. Only server/auth uses this; everything else asks
 * server/auth/viewer.ts who is calling.
 */

const secure = () => process.env.NODE_ENV === "production";

type CookieJar = Awaited<ReturnType<typeof cookies>>;

/**
 * Deletes a cookie with the same attributes it was set with. A bare
 * delete(name) omits Secure, and browsers ignore a `__Host-` cookie without
 * it, so in production the cookie would quietly survive (sign-out would do
 * nothing).
 */
export function clearCookie(jar: CookieJar, name: string): void {
  jar.delete({ name, path: "/", secure: secure(), httpOnly: true, sameSite: "lax" });
}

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
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  clearCookie(jar, cookieNames().session);
}
