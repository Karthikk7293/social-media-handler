/**
 * The account emails: confirm your email, reset your password, you already
 * have an account, your password was changed. Each returns a subject, a
 * plain-text body and an HTML body built from the same blocks, so the two
 * never drift apart.
 *
 * - Every interpolated value is HTML-escaped; links are absolute, built on
 *   the base URL passed in (appUrl()).
 * - Nothing the person typed (name, profile) appears in an email: the first
 *   three can go to an address whose owner never signed up, so they must not
 *   carry anyone's text.
 * - No images, tracking pixels or tracked links.
 *
 * Pure so node:test can load it.
 */
import { EMAIL_TOKEN_TTL_MS } from "../auth/email-tokens.ts";

export const APP_NAME = "Social Media Handler";

/** Where the emailed links land. The pages must exist at these paths. */
export const AUTH_EMAIL_PATHS = {
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
} as const;

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** An absolute http(s) link on the app's own origin. Throws for any other base, so a bad APP_URL fails loudly. */
export function appLink(baseUrl: string, path: string, query: Record<string, string> = {}): string {
  const base = new URL(baseUrl);
  if (base.protocol !== "https:" && base.protocol !== "http:") throw new Error("The email base URL must be http(s)");
  const url = new URL(path, base.origin);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return url.toString();
}

type Block =
  | { kind: "text"; text: string }
  | { kind: "button"; label: string; url: string }
  /** A sentence followed by a plain link. */
  | { kind: "link"; text: string; url: string };

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function renderText(blocks: readonly Block[]): string {
  const lines = blocks.map((b) =>
    b.kind === "text" ? b.text : b.kind === "link" ? `${b.text}\n${b.url}` : `${b.label}:\n${b.url}`,
  );
  return `${lines.join("\n\n")}\n\n${APP_NAME}\n`;
}

function renderHtml(subject: string, blocks: readonly Block[]): string {
  const body = blocks
    .map((b) => {
      if (b.kind === "text") return `<p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(b.text)}</p>`;
      const href = escapeHtml(b.url);
      if (b.kind === "link") {
        return `<p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(b.text)} <a href="${href}" style="color:#111827;word-break:break-all;">${href}</a></p>`;
      }
      return (
        `<p style="margin:0 0 8px;"><a href="${href}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;` +
        `text-decoration:none;border-radius:6px;font-weight:600;">${escapeHtml(b.label)}</a></p>` +
        `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#4b5563;word-break:break-all;">` +
        `If the button doesn't work, copy this link into your browser:<br>${href}</p>`
      );
    })
    .join("\n");
  return [
    "<!doctype html>",
    '<html lang="en">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:24px;background:#f3f4f6;font-family:${FONT};color:#111827;font-size:15px;">`,
    '<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:24px;">',
    `<p style="margin:0 0 20px;font-weight:700;">${escapeHtml(APP_NAME)}</p>`,
    body,
    "</div>",
    "</body>",
    "</html>",
  ].join("\n");
}

function build(subject: string, blocks: Block[], supportEmail: string | null | undefined): EmailContent {
  const all = supportEmail
    ? [...blocks, { kind: "text" as const, text: `Questions? Reply to this email or write to ${supportEmail}.` }]
    : blocks;
  return { subject, text: renderText(all), html: renderHtml(subject, all) };
}

function hoursText(ms: number): string {
  const hours = Math.round(ms / 3_600_000);
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

interface Common {
  /** The app's public origin, e.g. https://social.karthiq.in. */
  baseUrl: string;
  /** SUPPORT_EMAIL, mentioned at the end when set (it's also the reply-to address). */
  supportEmail?: string | null;
}

/** Sent after a password sign-up. The link confirms the address; until then the account can't sign in. */
export function verifyEmailMessage(input: Common & { token: string }): EmailContent {
  const url = appLink(input.baseUrl, AUTH_EMAIL_PATHS.verifyEmail, { token: input.token });
  return build(
    `Confirm your email for ${APP_NAME}`,
    [
      { kind: "text", text: `Confirm your email address to finish creating your ${APP_NAME} account. We'll ask for the password you chose when you signed up.` },
      { kind: "button", label: "Confirm my email", url },
      {
        kind: "text",
        text: `This link works for ${hoursText(EMAIL_TOKEN_TTL_MS["verify-email"])} and only once. If you didn't create an account, ignore this email: the account can't be used until it's confirmed.`,
      },
    ],
    input.supportEmail,
  );
}

/** Sent from "Forgot password?". Using the link also confirms the email address. */
export function resetPasswordMessage(input: Common & { token: string }): EmailContent {
  const url = appLink(input.baseUrl, AUTH_EMAIL_PATHS.resetPassword, { token: input.token });
  return build(
    `Reset your ${APP_NAME} password`,
    [
      { kind: "text", text: `Someone asked to reset the password for the ${APP_NAME} account with this email address.` },
      { kind: "button", label: "Choose a new password", url },
      {
        kind: "text",
        text: `This link works for ${hoursText(EMAIL_TOKEN_TTL_MS["reset-password"])} and only once. If you didn't ask for this, ignore this email: your password stays the same.`,
      },
    ],
    input.supportEmail,
  );
}

export interface SignInMethods {
  google: boolean;
  password: boolean;
  /** Whether the address is confirmed. A password account that isn't can finish through "forgot password". */
  emailVerified: boolean;
}

/**
 * Sent instead of a confirmation email when someone signs up with an
 * address that already has an account, so the sign-up page answers the same
 * either way and never reveals who has an account.
 */
export function existingAccountMessage(input: Common & { methods: SignInMethods }): EmailContent {
  const login = appLink(input.baseUrl, AUTH_EMAIL_PATHS.login);
  const forgot = appLink(input.baseUrl, AUTH_EMAIL_PATHS.forgotPassword);
  const { google, password, emailVerified } = input.methods;

  const blocks: Block[] = [
    {
      kind: "text",
      text: `Someone tried to create a ${APP_NAME} account with this email address, but there's already an account for it.`,
    },
  ];
  if (password && !emailVerified && !google) {
    blocks.push(
      { kind: "text", text: "The account was never confirmed. To finish setting it up, choose a password with this link:" },
      { kind: "button", label: "Set my password", url: forgot },
    );
  } else {
    const how =
      google && password
        ? "Sign in with Google or with your email and password."
        : google
          ? "This account signs in with Google: choose Continue with Google."
          : "Sign in with your email and password.";
    blocks.push({ kind: "text", text: how }, { kind: "button", label: "Sign in", url: login });
    if (password) blocks.push({ kind: "link", text: "Forgot your password? Reset it here:", url: forgot });
  }
  blocks.push({ kind: "text", text: "If this wasn't you, ignore this email: nothing has changed." });
  return build(`You already have a ${APP_NAME} account`, blocks, input.supportEmail);
}

/** Sent after a password reset or change. Other devices have been signed out. */
export function passwordChangedMessage(input: Common & { changedAt: Date; timeZone?: string }): EmailContent {
  const forgot = appLink(input.baseUrl, AUTH_EMAIL_PATHS.forgotPassword);
  const when = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: input.timeZone ?? "UTC",
  }).format(input.changedAt);
  const zone = input.timeZone ?? "UTC";
  return build(
    `Your ${APP_NAME} password was changed`,
    [
      { kind: "text", text: `The password for your ${APP_NAME} account was changed on ${when} (${zone}).` },
      { kind: "text", text: "Other devices have been signed out. If this was you, there's nothing else to do." },
      {
        kind: "text",
        text: input.supportEmail
          ? "If it wasn't you, reset your password now and reply to this email so we can help:"
          : "If it wasn't you, reset your password now:",
      },
      { kind: "button", label: "Reset my password", url: forgot },
    ],
    input.supportEmail,
  );
}
