import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { config } from "../env";
import { clearCookie } from "./session";
import { cookieNames, signOAuthState, verifyOAuthState, type OAuthStatePayload } from "./token";

/**
 * CSRF state (and PKCE verifier) for OAuth redirects, kept in a signed,
 * httpOnly cookie for 10 minutes. Used by Google sign-in and by every
 * platform connect flow.
 */

function secret(): string {
  const s = config().authSecret;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Starts a flow: returns the `state` to send and, with pkce, the S256 challenge. */
/**
 * `uid`: for connect flows, the user starting it. finishOAuth's caller must
 * check it against the signed-in user, so a callback link can't attach an
 * account to someone else's workspace.
 */
export async function beginOAuth(purpose: string, opts: { pkce?: boolean; returnTo?: string; uid?: string } = {}) {
  const state = randomToken(24);
  const codeVerifier = opts.pkce ? randomToken(48) : undefined;
  const jar = await cookies();
  jar.set(cookieNames().oauth, await signOAuthState({ purpose, state, codeVerifier, returnTo: opts.returnTo, uid: opts.uid }, secret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return { state, codeChallenge: codeVerifier ? pkceChallenge(codeVerifier) : undefined };
}

/**
 * Finishes a flow: checks the returned state against the cookie and clears it.
 * Returns null when the state is missing, expired, for another purpose, or doesn't match.
 */
export async function finishOAuth(purpose: string, returnedState: string | null): Promise<OAuthStatePayload | null> {
  const jar = await cookies();
  const payload = await verifyOAuthState(jar.get(cookieNames().oauth)?.value, secret());
  clearCookie(jar, cookieNames().oauth);
  if (!payload || !returnedState || payload.purpose !== purpose || payload.state !== returnedState) return null;
  return payload;
}

export { safeReturnTo } from "./return-to";
