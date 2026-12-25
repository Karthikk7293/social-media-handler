/**
 * Signed JWTs for the session cookie and the short-lived OAuth state cookie.
 * No Next.js imports, so proxy.ts can use it as well as server code.
 */
import { SignJWT, jwtVerify, type JWTPayload } from "jose";

export const SESSION_COOKIE = "smh_session";
export const OAUTH_STATE_COOKIE = "smh_oauth";
export const SESSION_DAYS = 30;

export interface SessionUser {
  email: string;
  name: string | null;
  picture: string | null;
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(user: SessionUser, secret: string): Promise<string> {
  return new SignJWT({ name: user.name, picture: user.picture, typ: "session" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.email)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey(secret));
}

export async function verifySession(token: string | undefined, secret: string): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"] });
    if (payload.typ !== "session" || typeof payload.sub !== "string") return null;
    return {
      email: payload.sub,
      name: typeof payload.name === "string" ? payload.name : null,
      picture: typeof payload.picture === "string" ? payload.picture : null,
    };
  } catch {
    return null;
  }
}

export interface OAuthStatePayload extends JWTPayload {
  /** "signin" for Google sign-in, or the platform being connected. */
  purpose: string;
  state: string;
  codeVerifier?: string;
  returnTo?: string;
}

export async function signOAuthState(payload: Omit<OAuthStatePayload, "typ">, secret: string): Promise<string> {
  return new SignJWT({ ...payload, typ: "oauth" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secretKey(secret));
}

export async function verifyOAuthState(token: string | undefined, secret: string): Promise<OAuthStatePayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"] });
    if (payload.typ !== "oauth") return null;
    return payload as OAuthStatePayload;
  } catch {
    return null;
  }
}
