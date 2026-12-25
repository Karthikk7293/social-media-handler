/**
 * Input rules for the Workspace & privacy page (renaming the workspace,
 * confirming deletion). Pure (zod and relative .ts imports only), so
 * node:test can load it. Client components may only `import type` from here:
 * the zod schema is built at load time.
 */
import { z } from "zod";
import { normalizeEmail, normalizeText } from "./waitlist-schema.ts";

export const WORKSPACE_NAME_MAX = 80;

const nameSchema = z
  .string({ error: "Enter a name for the workspace." })
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(1, { error: "Enter a name for the workspace." })
      .max(WORKSPACE_NAME_MAX, { error: `Keep the name under ${WORKSPACE_NAME_MAX} characters.` }),
  );

export type ParsedName = { ok: true; name: string } | { ok: false; error: string };

/** Trims, drops control characters and collapses whitespace, then checks the length. */
export function parseWorkspaceName(value: unknown): ParsedName {
  const result = nameSchema.safeParse(value);
  return result.success ? { ok: true, name: result.data } : { ok: false, error: result.error.issues[0]?.message ?? "That name isn't valid." };
}

const confirmSchema = z.string().max(320).transform(normalizeEmail);

/**
 * Deleting an account needs the person to type their own email address.
 * Case and surrounding spaces don't matter; anything else must match.
 */
export function deletionConfirmed(typed: unknown, accountEmail: string): boolean {
  const result = confirmSchema.safeParse(typed);
  return result.success && result.data !== "" && result.data === normalizeEmail(accountEmail);
}
