import "server-only";
import type { Platform } from "../../lib/types";
import { PlatformApiError } from "./adapter";

/**
 * fetch + JSON for platform APIs, with a timeout and readable errors.
 * Error messages never include tokens: we only surface the platform's own
 * error text and the status code.
 */

export interface RequestOptions extends Omit<RequestInit, "body"> {
  /** JSON body (sets Content-Type). */
  json?: unknown;
  /** Form body (application/x-www-form-urlencoded). */
  form?: Record<string, string>;
  /** Raw body, e.g. FormData or a stream. */
  body?: BodyInit;
  timeoutMs?: number;
}

function messageFrom(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const err = d.error;
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    if (typeof e.message === "string") return e.message;
    if (typeof e.error_user_msg === "string") return e.error_user_msg;
  }
  if (typeof err === "string") return typeof d.error_description === "string" ? `${err}: ${d.error_description}` : err;
  if (typeof d.detail === "string") return d.detail;
  if (typeof d.title === "string") return d.title;
  if (Array.isArray(d.errors) && d.errors[0] && typeof d.errors[0] === "object") {
    const first = d.errors[0] as Record<string, unknown>;
    if (typeof first.message === "string") return first.message;
  }
  if (typeof d.message === "string") return d.message;
  return null;
}

function isAuthFailure(status: number, data: unknown): boolean {
  if (status === 401) return true;
  // Meta: error code 190 = invalid, expired or revoked token.
  const err = (data as { error?: { code?: number } } | null)?.error;
  if (err && typeof err === "object" && err.code === 190) return true;
  // Google: invalid_grant on refresh.
  if ((data as { error?: unknown } | null)?.error === "invalid_grant") return true;
  return false;
}

export async function requestJson<T>(platform: Platform, url: string, options: RequestOptions = {}): Promise<T> {
  const { json, form, body, timeoutMs = 20_000, headers, ...init } = options;
  const finalHeaders = new Headers(headers);
  let finalBody: BodyInit | undefined = body;
  if (json !== undefined) {
    finalHeaders.set("Content-Type", "application/json");
    finalBody = JSON.stringify(json);
  } else if (form) {
    finalHeaders.set("Content-Type", "application/x-www-form-urlencoded");
    finalBody = new URLSearchParams(form).toString();
  }
  finalHeaders.set("Accept", "application/json");

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: finalHeaders, body: finalBody, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (err) {
    const reason = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "could not be reached";
    throw new PlatformApiError(platform, `${platform} API ${reason}`);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message = messageFrom(data) ?? `${platform} API returned ${res.status}`;
    throw new PlatformApiError(platform, message, res.status, isAuthFailure(res.status, data));
  }
  return data as T;
}

/** Build a URL with query params, skipping undefined values. */
export function withQuery(base: string, params: Record<string, string | number | boolean | undefined | null>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
}
