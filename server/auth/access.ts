/**
 * Who is calling, and what they may do. Pure decisions (no Next.js, no
 * MongoDB) so every rule here is unit-tested; server/auth/viewer.ts feeds
 * them the cookie, the user record and the environment.
 */
import { parseCalendarDate } from "../../lib/profile.ts";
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
  /**
   * No date of birth yet (a Google sign-up, or an account Google took over):
   * the person must finish their profile on /welcome before using the app.
   */
  needsProfile: boolean;
}

/**
 * The app isn't configured yet (no sign-in, MongoDB or encryption key), so
 * nobody can sign in. This viewer may only open /setup, the configuration
 * checklist; every other app page shows the interactive demo at /demo.
 */
export interface SetupViewer {
  kind: "setup";
}

export type Viewer = UserViewer | SetupViewer;

/** The user record fields access decisions need (see server/repositories/users.ts). */
export interface UserRecord {
  _id: string;
  email: string;
  name: string | null;
  picture: string | null;
  workspaceId: string;
  status: "active" | "disabled";
  sessionVersion: number;
  /** YYYY-MM-DD. Missing until the person gives it (sign-up form, or /welcome after Google). */
  dateOfBirth?: string | null;
}

/** True until the record holds a real date of birth. The 18+ check happens when it's entered. */
export function profileIncomplete(record: Pick<UserRecord, "dateOfBirth">): boolean {
  return parseCalendarDate(record.dateOfBirth ?? null) === null;
}

export interface AccessLists {
  /** ADMIN_EMAILS: admins also see Setup. Anyone else who signs in is a member. */
  adminEmails: readonly string[];
}

export function isAdminEmail(email: string, lists: AccessLists): boolean {
  return lists.adminEmails.includes(email.toLowerCase());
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
  lists: AccessLists;
}

/**
 * Null means "nobody": the caller sends them to the interactive demo or
 * /login (pages) or answers 401 (actions and API routes).
 *
 * Sign-up is open: anyone 18 or older gets a user and a private workspace,
 * with Google or with an email address and password they've confirmed. A session only counts while that user
 * still exists, is active and hasn't been signed out everywhere (version),
 * so disabling a user locks them out on their next request, not when their
 * cookie expires.
 */
export function resolveViewer(input: ResolveInput): Viewer | null {
  if (!input.live) return { kind: "setup" };

  const { claims, user } = input;
  if (
    claims &&
    user &&
    user._id === claims.userId &&
    user.status === "active" &&
    user.sessionVersion === claims.version &&
    user.email === claims.email.toLowerCase()
  ) {
    return {
      kind: "user",
      userId: user._id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: roleFor(user.email, input.lists),
      workspaceId: user.workspaceId,
      needsProfile: profileIncomplete(user),
    };
  }

  return null;
}

/**
 * Why a server action or API route must refuse this caller, or null when it
 * may go on (server/auth/viewer.ts authorize() throws accordingly).
 *
 * "profile-incomplete": signed in, but no date of birth yet, so the 18+ check
 * hasn't happened. Pages send that person to /welcome, but actions and API
 * routes can be called without opening a page, so they're refused here too.
 * Only finishing the profile, signing out and deleting the account opt out.
 */
export type AccessProblem = "signed-out" | "forbidden" | "profile-incomplete";

export function accessProblem(viewer: Viewer | null, permission: Permission, allowIncompleteProfile = false): AccessProblem | null {
  if (viewer?.kind !== "user") return "signed-out";
  if (!can(viewer, permission)) return "forbidden";
  if (viewer.needsProfile && !allowIncompleteProfile) return "profile-incomplete";
  return null;
}

export type Permission =
  /** See the workspace pages: the user's own workspace. */
  | "workspace:read"
  /** Save, connect, post in the user's own workspace. */
  | "workspace:write"
  /** The Setup page: which keys are set (names only, never values). */
  | "setup:view";

export function can(viewer: Viewer, permission: Permission): boolean {
  switch (permission) {
    case "workspace:read":
    case "workspace:write":
      return viewer.kind === "user";
    case "setup:view":
      // Before anything is configured there are no accounts, and the setup
      // guide is how the owner configures it. Once live: admins only.
      return viewer.kind === "user" ? viewer.role === "admin" : viewer.kind === "setup";
  }
}
