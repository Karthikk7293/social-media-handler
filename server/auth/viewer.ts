import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { config, flags } from "../env";
import { trustedScope, type WorkspaceScope } from "../db/scope";
import { findUserById } from "../repositories/users";
import { can, resolveViewer, type DemoViewer, type Permission, type UserViewer, type Viewer } from "./access";
import { hasDemoCookie, readSessionClaims } from "./session";

export type { DemoViewer, Permission, UserViewer, Viewer };

/**
 * The front door of the data access layer. Every page, server action, route
 * handler and service that reads or writes workspace data starts here.
 *
 * - Pages and server components: requireViewer() / requirePermission(),
 *   which redirect to /login.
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
  if (!live) return resolveViewer({ live, claims: null, user: null, demoCookie: false, lists: lists() });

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
  return resolveViewer({ live, claims, user, demoCookie: await hasDemoCookie(), lists: lists() });
});

function lists() {
  const c = config();
  return { adminEmails: c.adminEmails, allowedEmails: c.allowedEmails };
}

/** The signed-in user's own workspace. */
export function scopeOf(viewer: UserViewer): WorkspaceScope {
  return trustedScope(viewer.workspaceId);
}

/* ---------- Pages and server components ---------- */

/** Anyone who may see the app (a user or a demo viewer); everyone else goes to /login. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/** A page only a signed-in user (not a demo viewer) can use. */
export async function requireUserViewer(): Promise<UserViewer> {
  const viewer = await requireViewer();
  if (viewer.kind !== "user") redirect("/login");
  return viewer;
}

/** A page with its own permission (Setup, Sign-ups). Others get the 404 page, so the page's existence isn't confirmed. */
export async function requirePermission(permission: Permission): Promise<Viewer> {
  const viewer = await requireViewer();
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

export type Authorized =
  | { viewer: UserViewer; user: UserViewer; scope: WorkspaceScope; demo: false }
  | { viewer: DemoViewer; user: null; scope: null; demo: true };

/**
 * For actions and route handlers (treat each as a public endpoint). Throws
 * UnauthorizedError when nobody is signed in, ForbiddenError when the viewer
 * lacks `permission`. Demo viewers pass "workspace:write" checks with
 * demo: true, so the action can answer with a simulated success and save
 * nothing.
 */
export async function authorize(permission: Permission = "workspace:read"): Promise<Authorized> {
  const viewer = await getViewer();
  if (!viewer) throw new UnauthorizedError();
  if (viewer.kind === "demo") {
    if (permission !== "workspace:read" && permission !== "workspace:write" && !can(viewer, permission)) throw new ForbiddenError();
    return { viewer, user: null, scope: null, demo: true };
  }
  if (!can(viewer, permission)) throw new ForbiddenError();
  return { viewer, user: viewer, scope: scopeOf(viewer), demo: false };
}

/* ---------- Kept for the pages that still use the old names; prefer the functions above ---------- */

/** @deprecated Use requireViewer(). Returns the user, or null for a demo viewer. */
export async function requireUser(): Promise<UserViewer | null> {
  const viewer = await requireViewer();
  return viewer.kind === "user" ? viewer : null;
}

/** @deprecated Use getViewer(). The signed-in user, or null. */
export async function getSessionUser(): Promise<UserViewer | null> {
  const viewer = await getViewer();
  return viewer?.kind === "user" ? viewer : null;
}
