"use server";

/**
 * @public-actions
 *
 * Email-and-password accounts, for signed-out visitors: sign up, confirm the
 * email, sign in, send a link again, forgot password, choose a new password.
 * There's nobody to authorize yet, so every action here is rate-limited
 * instead (server/auth/throttle.ts; scripts/check-payments.mjs checks), and
 * validates everything it reads with the shared rules in lib/.
 *
 * Nothing here reveals whether an email has an account:
 * - Sign-up always ends on "check your email": a new account gets a
 *   confirmation link, an existing one a "you already have an account" email,
 *   and both paths cost one password hash. Emails go out after the response
 *   (sendAfterResponse), so timing doesn't tell either.
 * - "Forgot password" and "send again" always answer the same.
 * - Password sign-in answers "doesn't match" for a wrong password, an unknown
 *   email and a Google-only account alike, after the same scrypt work. Only
 *   the right password learns that the email still needs confirming.
 * - Emailed links are used only when the person submits the form (POST),
 *   never when the page loads, because mail scanners open links.
 * - Confirming an address also takes the password chosen at sign-up, so
 *   pressing the link in an email can't activate a password somebody else
 *   chose for that address.
 */

import { redirect } from "next/navigation";
import { decideAccount, existingAccountFrom } from "@/server/auth/account-linking";
import { hashEmailToken, parseEmailToken } from "@/server/auth/email-tokens";
import { checkNewPassword, dummyVerifyPassword, hashPassword, needsRehash, verifyPassword } from "@/server/auth/password";
import { clearThrottleFor, refundThrottleFor, requestIp, retryAfterText, throttleAttempt } from "@/server/auth/rate-limit";
import { startUserSession } from "@/server/auth/sign-in";
import { pathAfterSignIn } from "@/server/auth/sign-in-rules";
import { sendAfterResponse, sendExistingAccountEmail, sendPasswordChangedEmail, sendResetEmail, sendVerifyEmail } from "@/server/email/account-emails";
import { flags } from "@/server/env";
import { recordAudit } from "@/server/repositories/audit";
import { consumeEmailToken, deleteEmailTokensForUser, findEmailToken } from "@/server/repositories/auth-tokens";
import {
  createPasswordUser,
  findUserByEmail,
  findUserById,
  markEmailVerified,
  replacePasswordHash,
  setUserPassword,
} from "@/server/repositories/users";
import {
  echoValues,
  formText,
  parseEmailField,
  signInInputFrom,
  signUpInputFrom,
  SIGN_IN_PASSWORD_MAX,
  type AuthFormState,
} from "@/lib/auth-forms";
import { isEmailAddress, validateSignUp, type SignUpField } from "@/lib/profile";
import { legalInfo } from "@/lib/site";

const SOMETHING_WRONG = "Something went wrong on our side. Please try again in a moment.";
const SIGN_IN_OFF = "Sign-in isn't switched on for this site yet.";
const EMAIL_OFF = "Email sign-up and password emails aren't switched on for this site yet. Use Continue with Google for now.";
const NO_MATCH = "That email and password don't match. Check them and try again, or reset your password.";
const UNVERIFIED =
  "Confirm your email address first: open the link we sent when you signed up. Can't find it? Send a new one below.";
const LINK_EXPIRED = "This link has expired or was already used. Ask for a new one below.";
const WRONG_SIGN_UP_PASSWORD =
  "That isn't the password this account was created with. If you've forgotten it, or someone else signed up with your address, choose a new one below.";
const SEND_AGAIN_SECONDS = 30;

function disabledMessage(): string {
  const email = legalInfo().contactEmail;
  return email ? `This account is turned off. Contact support at ${email}.` : "This account is turned off. Contact support from the Contact page.";
}

function logFailure(action: string, err: unknown): void {
  console.error(`[auth] ${action} failed:`, err instanceof Error ? err.name : "unknown error");
}

const SIGN_UP_FIELDS = ["name", "email", "dateOfBirth", "country", "region", "designation", "designationOther"] as const;

/* ---------- Sign up ---------- */

/**
 * The sign-up form. Validates everything (the shared rules, then the breach
 * list), counts the attempt against the address and the IP address, then
 * follows decideAccount(): create an unconfirmed account and send the
 * confirmation link, or tell the existing account's owner by email. Either
 * way the visitor lands on /check-email.
 */
export async function signUpAction(_previous: AuthFormState<SignUpField>, formData: FormData): Promise<AuthFormState<SignUpField>> {
  if (!flags.email()) return { ok: false, message: EMAIL_OFF };
  const values = echoValues(formData, SIGN_UP_FIELDS);

  const checked = validateSignUp(signUpInputFrom(formData));
  if (!checked.ok) return { ok: false, fieldErrors: checked.errors, values };
  const data = checked.value;

  try {
    // Counted first: the breach check calls another service, so it mustn't be free to repeat.
    const ip = await requestIp();
    const attempts = await throttleAttempt("signup-ip", ip);
    if (!attempts.allowed) return { ok: false, message: `Too many sign-up attempts from this network. Try again ${retryAfterText(attempts)}.`, values };
    const breach = await checkNewPassword(data.password, { email: data.email, name: data.name });
    if (!breach.ok) return { ok: false, fieldErrors: { password: breach.message }, values };

    const byIp = await throttleAttempt("email-send-ip", ip);
    if (!byIp.allowed) return { ok: false, message: `Too many sign-ups from this network. Try again ${retryAfterText(byIp)}.`, values };
    const byEmail = await throttleAttempt("email-send", data.email);
    if (!byEmail.allowed) return { ok: false, message: `Too many emails to this address. Try again ${retryAfterText(byEmail)}.`, values };

    const existing = await findUserByEmail(data.email);
    const decision = decideAccount(existing ? existingAccountFrom(existing) : null, { kind: "password-sign-up" });
    if (decision.action === "create") {
      const user = await createPasswordUser({
        email: data.email,
        passwordHash: await hashPassword(data.password),
        name: data.name,
        dateOfBirth: data.dateOfBirth,
        country: data.country,
        region: data.region,
        designation: data.designation,
        designationOther: data.designationOther,
      });
      if (user) {
        await recordAudit("auth.signup", { userId: user._id, workspaceId: user.workspaceId }, "email and password");
        sendAfterResponse("verify-email", () => sendVerifyEmail(user));
      }
    } else {
      // The same scrypt work as a new account, so the answer takes as long.
      await dummyVerifyPassword(data.password);
      if (decision.action === "notify-existing" && existing) {
        sendAfterResponse("existing-account", () => sendExistingAccountEmail(existing));
      }
    }
  } catch (err) {
    logFailure("sign-up", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  redirect("/check-email?for=signup");
}

/* ---------- Sign in ---------- */

/**
 * Email-and-password sign-in. Counts the attempt by IP address and by email
 * before any hashing, always runs one scrypt (dummyVerifyPassword() when
 * there's no hash), and lets decideAccount() answer. On success: the email's
 * counter is cleared, the IP's attempt refunded, an outdated hash replaced,
 * and the session started.
 */
export async function signInWithPasswordAction(_previous: AuthFormState<"email" | "password">, formData: FormData): Promise<AuthFormState<"email" | "password">> {
  if (!flags.live()) return { ok: false, message: SIGN_IN_OFF };
  const { email, password, next } = signInInputFrom(formData);
  const values = email ? { email } : {};

  if (!email || !isEmailAddress(email)) return { ok: false, fieldErrors: { email: "Enter the email address you signed up with." }, values };
  if (!password) return { ok: false, fieldErrors: { password: "Enter your password." }, values };
  if (password.length > SIGN_IN_PASSWORD_MAX) return { ok: false, message: NO_MATCH, values };

  let target: string;
  try {
    const ip = await requestIp();
    const byIp = await throttleAttempt("signin-ip", ip);
    if (!byIp.allowed) return { ok: false, message: `Too many sign-in attempts from this network. Try again ${retryAfterText(byIp)}.`, values };
    const byEmail = await throttleAttempt("signin-email", email);
    if (!byEmail.allowed) return { ok: false, message: `Too many sign-in attempts for this email. Try again ${retryAfterText(byEmail)}, or reset your password.`, values };

    const user = await findUserByEmail(email);
    const matches = await verifyPassword(password, user?.passwordHash);
    const decision = decideAccount(user ? existingAccountFrom(user) : null, { kind: "password-sign-in", passwordMatches: matches });

    if (decision.action !== "sign-in" || !user) {
      const reason = decision.action === "deny" ? decision.reason : "invalid-credentials";
      // Ids only: the user id when the account exists, never the email typed.
      await recordAudit("auth.password_denied", { userId: user?._id ?? null, workspaceId: user?.workspaceId ?? null }, reason);
      if (reason === "email-not-verified") return { ok: false, message: UNVERIFIED, unverified: true, values };
      if (reason === "disabled") return { ok: false, message: disabledMessage(), values };
      return { ok: false, message: NO_MATCH, values };
    }

    await clearThrottleFor("signin-email", email);
    await refundThrottleFor("signin-ip", ip);
    if (needsRehash(user.passwordHash)) await replacePasswordHash(user._id, await hashPassword(password));
    await startUserSession(user);
    await recordAudit("auth.signin", { userId: user._id, workspaceId: user.workspaceId }, "email and password");
    target = pathAfterSignIn(user, next);
  } catch (err) {
    logFailure("sign-in", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  redirect(target);
}

/* ---------- Send a link again ---------- */

/**
 * "Send again" on /check-email, on the sign-in form (email not confirmed
 * yet) and on an expired link's page. `kind` "verify" sends a new
 * confirmation link to an unconfirmed password account; "reset" a new
 * reset link to any active account. The answer is the same whether or not
 * anything was sent.
 */
export async function sendLinkAgainAction(_previous: AuthFormState<"email">, formData: FormData): Promise<AuthFormState<"email">> {
  if (!flags.email()) return { ok: false, message: EMAIL_OFF };
  const kind = formText(formData, "kind") === "reset" ? "reset" : "verify";
  const parsed = parseEmailField(formData.get("email"));
  if (!parsed.ok) return { ok: false, fieldErrors: { email: parsed.error } };
  const { email } = parsed;
  const values = { email };

  try {
    const byIp = await throttleAttempt("email-send-ip", await requestIp());
    if (!byIp.allowed) return { ok: false, message: `Too many emails requested from this network. Try again ${retryAfterText(byIp)}.`, values };
    const byEmail = await throttleAttempt("email-send", email);
    if (!byEmail.allowed) return { ok: false, message: `Too many emails to this address. Try again ${retryAfterText(byEmail)}.`, values };

    const user = await findUserByEmail(email);
    if (user && user.status === "active") {
      const account = existingAccountFrom(user);
      if (kind === "reset") sendAfterResponse("reset-link", () => sendResetEmail(user));
      else if (account.hasPassword && !account.emailVerified) sendAfterResponse("verify-email", () => sendVerifyEmail(user));
    }
  } catch (err) {
    logFailure("send again", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  return {
    ok: true,
    values,
    retryAt: Date.now() + SEND_AGAIN_SECONDS * 1000,
    message:
      kind === "reset"
        ? "If that address has an account, a new link is on its way. It can take a minute or two; check your spam folder too."
        : "If that address has an account waiting to be confirmed, a new link is on its way. It can take a minute or two; check your spam folder too.",
  };
}

/* ---------- Forgot password ---------- */

/** /forgot-password: always ends on /check-email, whether or not the address has an account. */
export async function requestPasswordResetAction(_previous: AuthFormState<"email">, formData: FormData): Promise<AuthFormState<"email">> {
  if (!flags.email()) return { ok: false, message: EMAIL_OFF };
  const parsed = parseEmailField(formData.get("email"));
  if (!parsed.ok) return { ok: false, fieldErrors: { email: parsed.error } };
  const { email } = parsed;
  const values = { email };

  try {
    const byIp = await throttleAttempt("email-send-ip", await requestIp());
    if (!byIp.allowed) return { ok: false, message: `Too many emails requested from this network. Try again ${retryAfterText(byIp)}.`, values };
    const byEmail = await throttleAttempt("email-send", email);
    if (!byEmail.allowed) return { ok: false, message: `Too many emails to this address. Try again ${retryAfterText(byEmail)}.`, values };

    const user = await findUserByEmail(email);
    // Any active account, Google-only ones too: the link then adds a password. A turned-off account gets nothing.
    if (user && user.status === "active") sendAfterResponse("reset-link", () => sendResetEmail(user));
  } catch (err) {
    logFailure("forgot-password request", err);
    return { ok: false, message: SOMETHING_WRONG, values };
  }
  redirect("/check-email?for=reset");
}

/* ---------- Choose a new password (emailed link) ---------- */

/**
 * /reset-password's form. The link is checked only now, on submit: first
 * without using it up, so a password the rules reject doesn't burn the
 * link; then used (find-and-delete) right before the change. On success
 * every other session is signed out, this browser is signed in, and a
 * "your password was changed" email goes out.
 */
export async function resetPasswordAction(_previous: AuthFormState<"password">, formData: FormData): Promise<AuthFormState<"password">> {
  if (!flags.live()) return { ok: false, message: SIGN_IN_OFF };
  const token = parseEmailToken(formData.get("token"));
  if (!token) return { ok: false, message: LINK_EXPIRED, linkExpired: true };
  const password = formText(formData, "password");
  const tokenHash = hashEmailToken(token);

  let target: string;
  try {
    const byIp = await throttleAttempt("token-ip", await requestIp());
    if (!byIp.allowed) return { ok: false, message: `Too many attempts from this network. Try again ${retryAfterText(byIp)}.` };

    const pending = await findEmailToken(tokenHash, "reset-password");
    const user = pending ? await findUserById(pending.userId) : null;
    if (!pending || !user) return { ok: false, message: LINK_EXPIRED, linkExpired: true };
    if (user.status !== "active") return { ok: false, message: disabledMessage() };

    const check = await checkNewPassword(password, { email: user.email, name: user.name });
    if (!check.ok) return { ok: false, fieldErrors: { password: check.message } };

    const used = await consumeEmailToken(tokenHash, "reset-password");
    if (!used || used.userId !== user._id) return { ok: false, message: LINK_EXPIRED, linkExpired: true };

    const updated = await setUserPassword(user, await hashPassword(password));
    await startUserSession(updated);
    await recordAudit("auth.password_reset", { userId: updated._id, workspaceId: updated.workspaceId });
    const changedAt = new Date();
    sendAfterResponse("changed-notice", () => sendPasswordChangedEmail(updated, changedAt));
    target = pathAfterSignIn(updated, null);
  } catch (err) {
    logFailure("reset", err);
    return { ok: false, message: SOMETHING_WRONG };
  }
  redirect(target);
}

/* ---------- Confirm the email (emailed link) ---------- */

/**
 * /verify-email's form: the emailed link plus the password chosen at
 * sign-up. The link proves who owns the address; the password proves the
 * same person made the account (server/auth/account-linking.ts explains the
 * attack this stops). A wrong password doesn't use the link up, and counts
 * against the same limit as sign-in. On success the address is marked
 * confirmed, any other confirmation links stop working, and the person is
 * signed in.
 */
export async function verifyEmailAction(_previous: AuthFormState<"password">, formData: FormData): Promise<AuthFormState<"password">> {
  if (!flags.live()) return { ok: false, message: SIGN_IN_OFF };
  const token = parseEmailToken(formData.get("token"));
  if (!token) return { ok: false, message: LINK_EXPIRED, linkExpired: true };
  const password = formText(formData, "password");
  if (!password) return { ok: false, fieldErrors: { password: "Enter the password you chose when you signed up." } };
  if (password.length > SIGN_IN_PASSWORD_MAX) return { ok: false, fieldErrors: { password: WRONG_SIGN_UP_PASSWORD } };
  const tokenHash = hashEmailToken(token);

  let target: string;
  try {
    const byIp = await throttleAttempt("token-ip", await requestIp());
    if (!byIp.allowed) return { ok: false, message: `Too many attempts from this network. Try again ${retryAfterText(byIp)}.` };

    const pending = await findEmailToken(tokenHash, "verify-email");
    const user = pending ? await findUserById(pending.userId) : null;
    if (!pending || !user?.passwordHash) return { ok: false, message: LINK_EXPIRED, linkExpired: true };

    const byEmail = await throttleAttempt("signin-email", user.email);
    if (!byEmail.allowed) return { ok: false, message: `Too many attempts for this email. Try again ${retryAfterText(byEmail)}, or choose a new password below.` };

    const matches = await verifyPassword(password, user.passwordHash);
    const decision = decideAccount(existingAccountFrom(user), { kind: "confirm-email", passwordMatches: matches });
    if (decision.action !== "sign-in") {
      const reason = decision.action === "deny" ? decision.reason : "invalid-credentials";
      await recordAudit("auth.password_denied", { userId: user._id, workspaceId: user.workspaceId }, `confirm email: ${reason}`);
      if (reason === "disabled") return { ok: false, message: disabledMessage() };
      return { ok: false, fieldErrors: { password: WRONG_SIGN_UP_PASSWORD } };
    }

    const used = await consumeEmailToken(tokenHash, "verify-email");
    if (!used || used.userId !== user._id) return { ok: false, message: LINK_EXPIRED, linkExpired: true };
    const verified = await markEmailVerified(user._id, user.passwordHash);
    if (!verified) return { ok: false, message: LINK_EXPIRED, linkExpired: true };

    await deleteEmailTokensForUser(user._id, "verify-email");
    await clearThrottleFor("signin-email", user.email);
    await startUserSession(verified);
    await recordAudit("auth.email_verified", { userId: verified._id, workspaceId: verified.workspaceId });
    target = pathAfterSignIn(verified, null);
  } catch (err) {
    logFailure("email confirmation", err);
    return { ok: false, message: SOMETHING_WRONG };
  }
  redirect(target);
}
