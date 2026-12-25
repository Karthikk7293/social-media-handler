/**
 * Sends one email through Resend's HTTP API (POST https://api.resend.com/emails).
 *
 * - The API key, sender and reply-to address are arguments (server/env.ts
 *   reads them), and fetch can be swapped, so node:test never touches the
 *   network and this file never reads process.env.
 * - Never throws for API or network failures: callers get a SendEmailResult
 *   and decide what to tell the person. Messages never include the API key
 *   or the recipient's address, so they're safe to log.
 * - An idempotency key (kept by Resend for 24 hours) makes a retry of the
 *   same message safe: Resend answers again without sending twice.
 * - Resend refuses requests without a User-Agent header (403), so one is
 *   always sent.
 */

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const USER_AGENT = "social-media-handler/1.0";
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_IDEMPOTENCY_KEY = 256;

export interface ResendConfig {
  apiKey: string;
  /** EMAIL_FROM, e.g. `Social Media Handler <no-reply@mail.example.com>` on a domain verified in Resend. */
  from: string;
  /** SUPPORT_EMAIL, so replies reach a person. */
  replyTo?: string | null;
}

export interface OutgoingEmail {
  /** One recipient. */
  to: string;
  subject: string;
  text: string;
  html: string;
  /** emailIdempotencyKey(event, id). Same key and same content within 24 hours: sent once. */
  idempotencyKey?: string;
}

export type SendEmailError =
  /** No API key or sender. */
  | "not_configured"
  /** Resend rejected the message itself (bad address, unverified sending domain, bad idempotency key). */
  | "invalid_request"
  /** The API key is missing, wrong, restricted or suspended. */
  | "auth"
  /** Too many requests per second: retry shortly. */
  | "rate_limited"
  /** The daily or monthly sending quota is used up. */
  | "quota"
  /** The idempotency key is in use by a request still running (retryable) or was used for different content. */
  | "idempotency_conflict"
  | "server"
  | "timeout"
  | "network";

export type SendEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; error: SendEmailError; retryable: boolean; status: number | null; message: string };

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface SendOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

/** Resend accepts 1 to 256 characters; printable ASCII keeps it a safe header value. */
function validIdempotencyKey(key: string): boolean {
  return key.length > 0 && key.length <= MAX_IDEMPOTENCY_KEY && /^[\x21-\x7e]+$/.test(key);
}

/**
 * A key for Resend's Idempotency-Key header in its recommended
 * `<event-type>/<entity-id>` form, e.g. ("verify-email", tokenHash).
 */
export function emailIdempotencyKey(event: string, id: string): string {
  const key = `${event}/${id}`;
  if (!validIdempotencyKey(key)) {
    throw new Error("An email idempotency key must be 1 to 256 printable ASCII characters");
  }
  return key;
}

function failure(error: SendEmailError, retryable: boolean, status: number | null, message: string): SendEmailResult {
  return { ok: false, error, retryable, status, message };
}

/** No line breaks (header injection), a plausible address, within the RFC length limit. */
function plausibleAddress(value: string): boolean {
  return value.length > 0 && value.length <= 320 && !/[\r\n]/.test(value) && /^[^\s@]+@[^\s@]+$/.test(value);
}

/** Removes the API key and the recipient's address from text that will be logged. */
function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join("[redacted]");
  }
  return out.replace(/[\r\n]+/g, " ").slice(0, 200);
}

function classify(status: number, name: string): { error: SendEmailError; retryable: boolean } {
  if (name.includes("quota")) return { error: "quota", retryable: false };
  if (status === 429) return { error: "rate_limited", retryable: true };
  if (status === 409 && name === "concurrent_idempotent_requests") return { error: "idempotency_conflict", retryable: true };
  if (status === 409 && name === "invalid_idempotent_request") return { error: "idempotency_conflict", retryable: false };
  if (status === 401) return { error: "auth", retryable: false };
  // 403 is also Resend's answer for "this domain isn't verified" (validation_error).
  if (status === 403) return name === "validation_error" ? { error: "invalid_request", retryable: false } : { error: "auth", retryable: false };
  if (status >= 500) return { error: "server", retryable: true };
  return { error: "invalid_request", retryable: false };
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const data: unknown = JSON.parse(await res.text());
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function sendEmail(config: ResendConfig, email: OutgoingEmail, options: SendOptions = {}): Promise<SendEmailResult> {
  if (!config.apiKey || !config.from) return failure("not_configured", false, null, "Email sending isn't configured");
  if (!plausibleAddress(email.to)) return failure("invalid_request", false, null, "The recipient address isn't valid");
  if (!email.subject || /[\r\n]/.test(email.subject)) return failure("invalid_request", false, null, "The subject is empty or has line breaks");
  if (email.idempotencyKey !== undefined && !validIdempotencyKey(email.idempotencyKey)) {
    return failure("invalid_request", false, null, "The idempotency key must be 1 to 256 printable ASCII characters");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": USER_AGENT,
  };
  if (email.idempotencyKey) headers["Idempotency-Key"] = email.idempotencyKey;

  const body: Record<string, unknown> = {
    from: config.from,
    to: [email.to],
    subject: email.subject,
    text: email.text,
    html: email.html,
  };
  if (config.replyTo) body.reply_to = config.replyTo;

  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  const secrets = [config.apiKey, email.to];

  let res: Response;
  try {
    res = await doFetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return timedOut
      ? failure("timeout", true, null, "Resend did not answer in time")
      : failure("network", true, null, "Resend could not be reached");
  }

  const data = await readJson(res);
  if (res.ok) {
    return { ok: true, id: typeof data?.id === "string" ? data.id : null };
  }

  const name = typeof data?.name === "string" ? data.name : "";
  const detail = typeof data?.message === "string" ? data.message : "";
  const { error, retryable } = classify(res.status, name);
  const message = redact(`Resend answered ${res.status}${name ? ` ${name}` : ""}${detail ? `: ${detail}` : ""}`, secrets);
  return failure(error, retryable, res.status, message);
}
