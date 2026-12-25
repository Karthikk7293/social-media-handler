/**
 * Demo media: sample posts use `demo:` URLs, which the UI draws as labelled
 * placeholders instead of loading anything. Pure, so client components can
 * use it without importing server code.
 */

export const DEMO_MEDIA_PREFIX = "demo:";

export function isDemoMediaUrl(url: string): boolean {
  return url.startsWith(DEMO_MEDIA_PREFIX);
}
