/**
 * Signed JWTs for the session cookie and the short-lived OAuth state cookie,
 * plus the cookie names. No Next.js imports, so proxy.ts can use it too.
 */
import { SignJWT, jwtVerify, type JWTPayload } from "jose";

export const SESSION_DAYS = 30;

/**
 * Cookie names. In production they carry the `__Host-` prefix: the browser
 * then only accepts them from this exact host, over HTTPS, for the whole
 * path. Other sites on the same parent domain (sibling *.karthiq.in apps)
 * can't plant or overwrite them. Local http://localhost can't use the
 * prefix, so it's dropped there.
 */
export function cookieNames(production = process.env.NODE_ENV === "production") {
  const prefix = production ? "__Host-" : "";
  return {
    session: `${prefix}smh_session`,
    oauth: `${prefix}smh_oauth`,
    demo: `${prefix}smh_demo`,
  };
}

/** What the session cookie proves. The user is still looked up in MongoDB on every request. */
export interface SessionClaims {
  userId: string;
  email: string;
  name: string | null;
  picture: string | null;
  /** Must match the user's sessionVersion; bumping it signs the user out everywhere. */
  version: number;
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims, secret: string): Promise<string> {
  return new SignJWT({ email: claims.email, name: claims.name, picture: claims.picture, ver: claims.version, typ: "session" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey(secret));
}

export async function verifySession(token: string | undefined, secret: string | undefined): Promise<SessionClaims | null> {
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"] });
    if (payload.typ !== "session" || typeof payload.sub !== "string" || payload.sub === "") return null;
    if (typeof payload.email !== "string" || typeof payload.ver !== "number") return null;
    return {
      userId: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : null,
      picture: typeof payload.picture === "string" ? payload.picture : null,
      version: payload.ver,
    };
  } catch {
    return null;
  }
}

export interface OAuthStatePayload extends JWTPayload {
  /** "signin" for Google sign-in, or `connect:<platform>`. */
  purpose: string;
  state: string;
  codeVerifier?: string;
  returnTo?: string;
  /** For connect flows: the user who started it. The callback must be finished by the same user. */
  uid?: string;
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
