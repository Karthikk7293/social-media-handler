import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { config, flags } from "../env";
import { trustedScope, type WorkspaceScope } from "../db/scope";
import { findUserById } from "../repositories/users";
import { accessProblem, can, resolveViewer, type Permission, type SetupViewer, type UserViewer, type Viewer } from "./access";
import { readSessionClaims } from "./session";
import { WELCOME_PATH } from "./sign-in-rules";

export type { Permission, SetupViewer, UserViewer, Viewer };

/**
 * The front door of the data access layer. Every page, server action, route
 * handler and service that reads or writes workspace data starts here.
 *
 * - Pages and server components: requireUser() / requirePermission().
 *   Signed-out visitors go to the interactive demo (/demo), or to /login for
 *   Setup.
 * - Server actions and API routes: authorize(), which throws
 *   UnauthorizedError / ForbiddenError (turn them into a 401/403 or an
 *   ActionResult error).
 * - Services: call one of the above themselves, so a page that forgets to
 *   check still can't leak data. Background jobs don't: they get a scope
 *   from the stored document (server/db/scope.ts).
 *
 * The answer is cached for the request, so calling it many times is free.
 * A layout check alone is not enough: layouts don't re-render on every
 * navigation (Next.js authentication guide).
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const live = flags.live();
  if (!live) return resolveViewer({ live, claims: null, user: null, lists: lists() });

  const claims = await readSessionClaims();
  let user = null;
  if (claims) {
    try {
      user = await findUserById(claims.userId);
    } catch (err) {
      // The database is unreachable: fail closed. The request errors instead of going on unchecked.
      console.error("[auth] could not load the user:", err instanceof Error ? err.message : err);
      throw err;
    }
  }
  return resolveViewer({ live, claims, user, lists: lists() });
});

function lists() {
  const c = config();
  return { adminEmails: c.adminEmails };
}

/** The signed-in user's own workspace. */
export function scopeOf(viewer: UserViewer): WorkspaceScope {
  return trustedScope(viewer.workspaceId);
}

/* ---------- Pages and server components ---------- */

/**
 * A signed-in user, for every workspace page. Anyone else sees the
 * interactive demo instead (proxy.ts sends them there first, with the page
 * they asked for as ?next=, so they come back to it after signing in).
 * Someone who hasn't given their date of birth yet finishes their profile
 * on /welcome first (the app layout sends them there with ?next=; this is
 * the backstop).
 */
export async function requireUser(): Promise<UserViewer> {
  const viewer = await getViewer();
  if (viewer?.kind !== "user") redirect("/demo");
  if (viewer.needsProfile) redirect(WELCOME_PATH);
  return viewer;
}

/** A page with its own permission (Setup). Others get the 404 page, so the page's existence isn't confirmed. */
export async function requirePermission(permission: Permission): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!can(viewer, permission)) notFound();
  return viewer;
}

/* ---------- Server actions and route handlers ---------- */

export class UnauthorizedError extends Error {
  constructor() {
    super("You need to sign in again.");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You don't have access to that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Signed in, but the date of birth (18+) is still missing: finish on /welcome first. */
export class ProfileIncompleteError extends ForbiddenError {
  constructor() {
    super("Finish setting up your profile first.");
    this.name = "ProfileIncompleteError";
  }
}

export interface Authorized {
  viewer: UserViewer;
  user: UserViewer;
  scope: WorkspaceScope;
}

/**
 * For actions and route handlers (treat each as a public endpoint). Throws
 * UnauthorizedError unless a user is signed in, ForbiddenError when they lack
 * `permission`, and ProfileIncompleteError (a ForbiddenError) while they
 * haven't given their date of birth. `allowIncompleteProfile` is only for
 * what /welcome itself offers: finishing the profile, signing out everywhere
 * and deleting the account. The scope is always the user's own workspace.
 */
export async function authorize(
  permission: Permission = "workspace:read",
  { allowIncompleteProfile = false }: { allowIncompleteProfile?: boolean } = {},
): Promise<Authorized> {
  const viewer = await getViewer();
  const problem = accessProblem(viewer, permission, allowIncompleteProfile);
  if (problem === "forbidden") throw new ForbiddenError();
  if (problem === "profile-incomplete") throw new ProfileIncompleteError();
  if (problem || viewer?.kind !== "user") throw new UnauthorizedError();
  return { viewer, user: viewer, scope: scopeOf(viewer) };
}
