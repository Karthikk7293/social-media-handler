"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { existingAccountFrom } from "@/server/auth/account-linking";
import { checkNewPassword, hashPassword, verifyPassword } from "@/server/auth/password";
import { clearThrottleFor, retryAfterText, throttleAttempt } from "@/server/auth/rate-limit";
import { endSession, startSession } from "@/server/auth/session";
import { afterWelcomePath, onlyUnderage } from "@/server/auth/sign-in-rules";
import { ForbiddenError, UnauthorizedError, authorize, type Authorized } from "@/server/auth/viewer";
import { sendAfterResponse, sendPasswordChangedEmail, sendResetEmail } from "@/server/email/account-emails";
import { flags } from "@/server/env";
import { recordAudit } from "@/server/repositories/audit";
import { findUserById, setUserPassword, updateUserProfile } from "@/server/repositories/users";
import { deleteAccountAndData, workspaceHasData } from "@/server/services/workspace";
import { echoValues, formText, PROFILE_FORM_FIELDS, profileInputFrom, type AuthFormState } from "@/lib/auth-forms";
import { validateProfile, validateProfileDetails, type ProfileDetailsField, type ProfileField } from "@/lib/profile";

/**
 * The signed-in person's own profile and password: finishing the profile on
 * /welcome (date of birth, 18+), editing it in Settings, and changing or
 * setting a password. Each acts only on the caller's own record (the user
 * id comes from the session, never from the form).
 */

const SOMETHING_WRONG = "Something went wrong on our side. Please try again in a moment.";

async function authorizeWrite(options?: { allowIncompleteProfile: boolean }): Promise<Authorized | { error: string }> {
  try {
    return await authorize("workspace:write", options);
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { error: err.message };
    throw err;
  }
}

function logFailure(action: string, err: unknown): void {
  console.error(`[profile] ${action} failed:`, err instanceof Error ? err.name : "unknown error");
}

/* ---------- /welcome ---------- */

/**
 * Finishes the profile: name, date of birth (18 or older) and the optional
 * details. Someone under 18 is signed out and their date of birth isn't
 * stored; an account that holds nothing yet (a Google sign-up a moment ago)
 * is deleted as well. Otherwise it goes on to the page they asked for.
 */
export async function completeProfileAction(_previous: AuthFormState<ProfileField>, formData: FormData): Promise<AuthFormState<ProfileField>> {
  const auth = await authorizeWrite({ allowIncompleteProfile: true });
  if ("error" in auth) return { ok: false, message: auth.error };
  const { scope, user } = auth;
  // Already finished: the date of birth is set once, here, and never changed afterwards.
  if (!user.needsProfile) redirect(afterWelcomePath(formText(formData, "next")));
  const values = echoValues(formData, PROFILE_FORM_FIELDS);

  const checked = validateProfile(profileInputFrom(formData));
  if (!checked.ok && !onlyUnderage(checked.errors)) return { ok: false, fieldErrors: checked.errors, values };

  if (!checked.ok) {
    // Under 18: nothing typed here is kept.
    let deleted = false;
    try {
      if (!(await workspaceHasData(scope))) {
        await deleteAccountAndData(scope, user.userId);
        deleted = true;
      }
    } catch (err) {
      logFailure("under-18 account removal", err);
    }
    await recordAudit(deleted ? "workspace.delete" : "auth.signout", { userId: user.userId, workspaceId: user.workspaceId }, "under 18");
    await endSession();
    redirect(`/login?error=${deleted ? "underage" : "underage_kept"}`);
  }

  try {
    const { name, dateOfBirth, country, region, designation, designationOther } = checked.value;
    await updateUserProfile(user.userId, { name, dateOfBirth, country, region, designation, designationOther });
  } catch (err) {
    logFailure("profile completion", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  redirect(afterWelcomePath(formText(formData, "next")));
}

/* ---------- Settings: profile ---------- */

const DETAIL_FIELDS = ["name", "country", "region", "designation", "designationOther"] as const satisfies readonly ProfileDetailsField[];

/** Settings → Profile: name, country, state/region and designation. The email and date of birth can't change here. */
export async function updateProfileAction(
  _previous: AuthFormState<ProfileDetailsField>,
  formData: FormData,
): Promise<AuthFormState<ProfileDetailsField>> {
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, message: auth.error };
  const values = echoValues(formData, DETAIL_FIELDS);

  const checked = validateProfileDetails(profileInputFrom(formData));
  if (!checked.ok) return { ok: false, fieldErrors: checked.errors, values };

  try {
    await updateUserProfile(auth.user.userId, checked.value);
  } catch (err) {
    logFailure("profile update", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  revalidatePath("/settings");
  return { ok: true, message: "Saved.", values };
}

/* ---------- Settings: password ---------- */

type PasswordField = "currentPassword" | "newPassword";

/**
 * Settings → Password, for accounts that have one: the current password,
 * then the new one (the shared rules and the breach list). Every other
 * session is signed out; this one carries on with the new session version,
 * and a "your password was changed" email goes out.
 */
export async function changePasswordAction(_previous: AuthFormState<PasswordField>, formData: FormData): Promise<AuthFormState<PasswordField>> {
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, message: auth.error };
  const current = formText(formData, "currentPassword");
  const next = formText(formData, "newPassword");
  if (!current) return { ok: false, fieldErrors: { currentPassword: "Enter your current password." } };

  try {
    const user = await findUserById(auth.user.userId);
    if (!user) return { ok: false, message: SOMETHING_WRONG };
    if (!existingAccountFrom(user).hasPassword) return { ok: false, message: "This account has no password yet. Use Set a password instead." };

    // The same counter as sign-in for this email, so a stolen session can't guess the current password at leisure.
    const attempt = await throttleAttempt("signin-email", user.email);
    if (!attempt.allowed) return { ok: false, message: `Too many attempts. Try again ${retryAfterText(attempt)}.` };
    if (!(await verifyPassword(current, user.passwordHash))) {
      return { ok: false, fieldErrors: { currentPassword: "That isn't your current password." } };
    }

    const check = await checkNewPassword(next, { email: user.email, name: user.name });
    if (!check.ok) return { ok: false, fieldErrors: { newPassword: check.message } };

    const updated = await setUserPassword(user, await hashPassword(next));
    await clearThrottleFor("signin-email", user.email);
    await startSession({ userId: updated._id, email: updated.email, name: updated.name, picture: updated.picture, version: updated.sessionVersion });
    await recordAudit("auth.password_changed", { userId: updated._id, workspaceId: updated.workspaceId });
    const changedAt = new Date();
    sendAfterResponse("changed-notice", () => sendPasswordChangedEmail(updated, changedAt));
  } catch (err) {
    logFailure("change", err);
    return { ok: false, message: SOMETHING_WRONG };
  }
  revalidatePath("/settings");
  return { ok: true, message: "Changed. Other devices have been signed out." };
}

/**
 * Settings → Set a password, for Google-only accounts: emails a link to
 * choose one (the reset link), rather than taking a password here. Using
 * the link proves the person still controls the address, so a borrowed or
 * stolen session can't add a password to the account.
 */
export async function sendSetPasswordLinkAction(_previous: AuthFormState, _formData: FormData): Promise<AuthFormState> {
  void _formData;
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, message: auth.error };
  if (!flags.email()) return { ok: false, message: "Password emails aren't switched on for this site yet." };

  try {
    const user = await findUserById(auth.user.userId);
    if (!user) return { ok: false, message: SOMETHING_WRONG };
    if (existingAccountFrom(user).hasPassword) return { ok: false, message: "You already have a password. Change it with the form instead." };

    const attempt = await throttleAttempt("email-send", user.email);
    if (!attempt.allowed) return { ok: false, message: `We've sent a few links already. Try again ${retryAfterText(attempt)}.` };
    const sent = await sendResetEmail(user);
    if (!sent.ok) return { ok: false, message: "We couldn't send the email just now. Please try again in a few minutes." };
    return { ok: true, message: `We've sent a link to ${user.email}. It works for 1 hour.` };
  } catch (err) {
    logFailure("set-password link", err);
    return { ok: false, message: SOMETHING_WRONG };
  }
}
