/**
 * Making what a platform sends safe to show: error text without tokens or
 * raw payloads, and links that can only be https. Pure: safe for server
 * code and node:test.
 */

/** Longest error text shown to a person. */
const MAX_ERROR_CHARS = 240;

/**
 * Platform error text, made safe to show: secrets in query strings, bearer
 * tokens and token-shaped strings are hidden, a JSON payload is cut off, and
 * it's kept short. Empty results fall back to `fallback`.
 */
export function scrubErrorText(raw: string, fallback: string): string {
  let text = typeof raw === "string" ? raw : "";
  // A raw response body pasted into the message: keep the sentence before it.
  const payload = text.search(/[{[]\s*["{[]/);
  if (payload !== -1) text = text.slice(0, payload);
  text = text
    .replace(/\b(access_token|refresh_token|client_secret|id_token|token|key|secret|code|signature|sig)=([^&\s"']+)/gi, "$1=[hidden]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [hidden]")
    // Meta (EAA…, IGQ…/IGAA…), Google (ya29.…) and other long opaque tokens.
    .replace(/\b(?:EAA|IGQ|IGAA)[A-Za-z0-9_-]{16,}/g, "[hidden]")
    .replace(/\bya29\.[A-Za-z0-9._-]+/g, "[hidden]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[hidden]")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return fallback;
  return text.length > MAX_ERROR_CHARS ? `${text.slice(0, MAX_ERROR_CHARS - 1)}…` : text;
}

/** An https link from a platform, or null. Anything else (javascript:, data:, http:) is dropped. */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2_000) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
