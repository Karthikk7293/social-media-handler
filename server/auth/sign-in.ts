import "server-only";
import { deleteEmailTokensForUser } from "../repositories/auth-tokens";
import {
  applyUserUpdate,
  createGoogleUser,
  findUserByEmail,
  touchLastSignIn,
  type GoogleProfile,
  type UserDoc,
} from "../repositories/users";
import { createWorkspace, workspaceDisplayName } from "../repositories/workspaces";
import { decideAccount, existingAccountFrom } from "./account-linking";
import { startSession } from "./session";
import { googleSignInUpdate } from "./sign-in-rules";

/**
 * The steps every sign-in shares, and Google sign-in's account rules
 * (server/auth/account-linking.ts decides; this applies). Password sign-in,
 * email confirmation and password reset live in app/actions/password-auth.ts.
 */

export type GoogleSignInOutcome =
  | {
      ok: true;
      user: UserDoc;
      created: boolean;
      /** Google was added to an existing password account. */
      linked: boolean;
      /** That account was unconfirmed: its password and profile were dropped (pre-registration hijacking defence). */
      tookOver: boolean;
    }
  | { ok: false; reason: "disabled"; userId: string; workspaceId: string | null };

/**
 * A verified Google identity → the user to sign in. Creates the account on a
 * first visit, links Google to a confirmed password account, and takes over
 * an unconfirmed one. Safe when two first sign-ins race (unique email index:
 * the loser looks again and signs in to the winner's record).
 */
export async function signInWithGoogle(profile: GoogleProfile): Promise<GoogleSignInOutcome> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await findUserByEmail(profile.email);
    const decision = decideAccount(existing ? existingAccountFrom(existing) : null, { kind: "google" });

    if (decision.action === "create") {
      const user = await createGoogleUser(profile);
      if (user) return { ok: true, user, created: true, linked: false, tookOver: false };
      continue;
    }
    if (decision.action === "deny") {
      return { ok: false, reason: "disabled", userId: decision.userId ?? "", workspaceId: existing?.workspaceId ?? null };
    }
    if (decision.action === "sign-in" && existing) {
      const user = await applyUserUpdate(existing._id, googleSignInUpdate(existing, decision.changes, profile, new Date()));
      if (!user) continue;
      if (decision.changes.revokeEmailTokens) await deleteEmailTokensForUser(existing._id);
      return {
        ok: true,
        user,
        created: false,
        linked: decision.changes.addProvider === "google" && existingAccountFrom(existing).hasPassword,
        tookOver: decision.changes.removePassword,
      };
    }
    throw new Error(`Unexpected account decision for Google sign-in: ${decision.action}`);
  }
  throw new Error("Could not save the user");
}

/**
 * Everything after the person is known and allowed in: their workspace
 * exists (created on the first sign-in; idempotent, so it also repairs a
 * missing one), the last sign-in time is recorded, and the session cookie
 * is set with the record's current session version.
 */
export async function startUserSession(user: UserDoc): Promise<void> {
  await createWorkspace(user.workspaceId, { ownerId: user._id, name: workspaceDisplayName(user.name, user.email) });
  await touchLastSignIn(user._id);
  await startSession({ userId: user._id, email: user.email, name: user.name, picture: user.picture, version: user.sessionVersion });
}
