import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { config, flags } from "../env";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession, type SessionUser } from "./token";

export type { SessionUser };

/**
 * The data access layer's auth check. Pages, server actions and route
 * handlers each call one of these: a page-level check doesn't protect the
 * actions defined in it.
 *
 * When sign-in isn't configured the app is an open demo: there is no user,
 * and nothing real is readable or writable (flags.storage() needs auth too).
 */

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const secret = config().authSecret;
  if (!flags.auth() || !secret) return null;
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value, secret);
});

/** For pages and layouts: sends signed-out visitors to /login when sign-in is on. */
export async function requireUser(): Promise<SessionUser | null> {
  if (!flags.auth()) return null;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("You need to sign in again.");
    this.name = "UnauthorizedError";
  }
}

/**
 * For server actions and route handlers. Returns whether the call runs in
 * demo mode (nothing saved). Throws UnauthorizedError when sign-in is on and
 * the caller has no valid session.
 */
export async function authorize(): Promise<{ user: SessionUser | null; demo: boolean }> {
  if (!flags.auth()) return { user: null, demo: true };
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError();
  return { user, demo: !flags.storage() };
}

export async function startSession(user: SessionUser): Promise<void> {
  const secret = config().authSecret;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(user, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
