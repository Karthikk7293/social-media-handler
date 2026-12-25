/**
 * Who is calling, and what they may do. Pure decisions (no Next.js, no
 * MongoDB) so every rule here is unit-tested; server/auth/viewer.ts feeds
 * them the cookie, the user record and the environment.
 */
import type { SessionClaims } from "./token.ts";

export type Role = "admin" | "member";

/** A signed-in person. They only ever see their own workspace. */
export interface UserViewer {
  kind: "user";
  userId: string;
  email: string;
  name: string | null;
  picture: string | null;
  role: Role;
  workspaceId: string;
}

/**
 * Sample data, nothing saved. "setup": the app isn't configured yet, so
 * everyone gets the demo. "visitor": the app is live and a signed-out
 * visitor chose "Try the demo".
 */
export interface DemoViewer {
  kind: "demo";
  reason: "setup" | "visitor";
}

export type Viewer = UserViewer | DemoViewer;

/** The user record fields access decisions need (see server/repositories/users.ts). */
export interface UserRecord {
  _id: string;
  email: string;
  name: string | null;
  picture: string | null;
  workspaceId: string;
  status: "active" | "disabled";
  sessionVersion: number;
}

export interface AccessLists {
  /** ADMIN_EMAILS: can sign in, see Setup and the sign-up list. */
  adminEmails: readonly string[];
  /** ALLOWED_EMAILS: can sign in. Sign-in is invite-only for now. */
  allowedEmails: readonly string[];
}

export function isAdminEmail(email: string, lists: AccessLists): boolean {
  return lists.adminEmails.includes(email.toLowerCase());
}

export function maySignIn(email: string, lists: AccessLists): boolean {
  const e = email.toLowerCase();
  return lists.adminEmails.includes(e) || lists.allowedEmails.includes(e);
}

export function roleFor(email: string, lists: AccessLists): Role {
  return isAdminEmail(email, lists) ? "admin" : "member";
}

export interface ResolveInput {
  /** isLiveConfigured(): sign-in, MongoDB and encryption are set up. */
  live: boolean;
  /** The verified session cookie, if any. */
  claims: SessionClaims | null;
  /** The user record for claims.userId, if found. */
  user: UserRecord | null;
  /** The visitor chose "Try the demo". */
  demoCookie: boolean;
  lists: AccessLists;
}

/**
 * Null means "nobody": the caller sends them to /login (pages) or answers
 * 401 (actions and API routes).
 *
 * A session only counts while the user still exists, is active, hasn't been
 * signed out everywhere (version) and is still on the access lists, so
 * removing an email from ALLOWED_EMAILS locks that person out on their next
 * request, not when their cookie expires.
 */
export function resolveViewer(input: ResolveInput): Viewer | null {
  if (!input.live) return { kind: "demo", reason: "setup" };

  const { claims, user } = input;
  if (
    claims &&
    user &&
    user._id === claims.userId &&
    user.status === "active" &&
    user.sessionVersion === claims.version &&
    user.email === claims.email.toLowerCase() &&
    maySignIn(user.email, input.lists)
  ) {
    return {
      kind: "user",
      userId: user._id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: roleFor(user.email, input.lists),
      workspaceId: user.workspaceId,
    };
  }

  return input.demoCookie ? { kind: "demo", reason: "visitor" } : null;
}

export type Permission =
  /** See the workspace pages (real data for users, sample data for demo viewers). */
  | "workspace:read"
  /** Save, connect, post. Demo viewers get a simulated success instead. */
  | "workspace:write"
  /** The Setup page: which keys are set (names only, never values). */
  | "setup:view"
  /** The early-access sign-up list (other people's emails). */
  | "signups:view";

export function can(viewer: Viewer, permission: Permission): boolean {
  switch (permission) {
    case "workspace:read":
      return true;
    case "workspace:write":
      return viewer.kind === "user";
    case "setup:view":
      // Before anything is configured there are no accounts, and the setup
      // guide is how the owner configures it. Once live: admins only.
      return viewer.kind === "user" ? viewer.role === "admin" : viewer.reason === "setup";
    case "signups:view":
      return viewer.kind === "user" && viewer.role === "admin";
  }
}
