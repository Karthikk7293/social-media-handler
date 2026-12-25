import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { appUrl, config } from "../env";
import { requestJson, withQuery } from "../platforms/http";
import { maySignIn } from "./access";
import type { GoogleProfile } from "../repositories/users";

/** Google sign-in (OpenID Connect). YouTube access is a separate consent, done on the Accounts page. */

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export function signInRedirectUri(): string {
  return `${appUrl()}/api/auth/google/callback`;
}

export function googleSignInUrl(state: string, codeChallenge: string): string {
  return withQuery(AUTHORIZE_URL, {
    client_id: config().googleClientId,
    redirect_uri: signInRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
}

export type SignInResult = { ok: true; profile: GoogleProfile } | { ok: false; reason: "not_allowed" | "unverified" };

/** Code -> ID token -> verified email on the access lists (ADMIN_EMAILS or ALLOWED_EMAILS). */
export async function completeGoogleSignIn(code: string, codeVerifier: string): Promise<SignInResult> {
  const c = config();
  const tokens = await requestJson<{ id_token?: string }>("youtube", TOKEN_URL, {
    method: "POST",
    form: {
      code,
      client_id: c.googleClientId ?? "",
      client_secret: c.googleClientSecret ?? "",
      redirect_uri: signInRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    },
  });
  if (!tokens.id_token) throw new Error("Google did not return an ID token");

  const { payload } = await jwtVerify(tokens.id_token, JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: c.googleClientId,
  });

  const email = typeof payload.email === "string" ? payload.email.toLowerCase() : null;
  if (!email || payload.email_verified !== true) return { ok: false, reason: "unverified" };
  if (!maySignIn(email, { adminEmails: c.adminEmails, allowedEmails: c.allowedEmails })) return { ok: false, reason: "not_allowed" };

  return {
    ok: true,
    profile: {
      email,
      name: typeof payload.name === "string" ? payload.name : null,
      picture: typeof payload.picture === "string" ? payload.picture : null,
    },
  };
}
