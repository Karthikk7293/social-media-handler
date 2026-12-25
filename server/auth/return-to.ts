const BASE = "https://return-to.invalid";

/**
 * proxy.ts copies the path a signed-in visitor asked for into this request
 * header, so the app layout can send someone with an unfinished profile to
 * /welcome?next=<that path>. Only ever read through safeReturnTo().
 */
export const REQUEST_PATH_HEADER = "x-smh-path";

/**
 * Only same-site paths are allowed as post-login destinations. Pure.
 *
 * Browsers strip tabs and newlines from URLs and read "\\" as "/", so
 * "/\t/evil.com" or "/\\evil.com" would leave the site. Anything with a
 * control character or a backslash is refused, and the rest is resolved
 * against a fixed origin: only a path on that same origin is kept.
 */
export function safeReturnTo(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  return url.pathname + url.search + url.hash;
}
