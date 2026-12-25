/**
 * Text clean-up for form input. Pure, so node:test and client code can use it.
 */

// C0 control characters and DEL (whitespace among them is collapsed separately).
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Control characters removed, runs of whitespace collapsed to one space, trimmed. */
export function normalizeText(value: string): string {
  return value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
}

/** Trimmed and lower-cased, so the same address always compares equal. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
