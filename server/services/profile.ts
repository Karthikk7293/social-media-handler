import "server-only";
import { existingAccountFrom } from "../auth/account-linking";
import type { UserViewer } from "../auth/viewer";
import { findUserById } from "../repositories/users";
import type { DesignationId } from "../../lib/profile";

/**
 * What the Settings and /welcome pages show about the signed-in person's
 * own account. Never the password hash, the session version or any id.
 */
export interface AccountProfile {
  name: string | null;
  email: string;
  /** YYYY-MM-DD, or null until it's given. */
  dateOfBirth: string | null;
  country: string | null;
  region: string | null;
  designation: DesignationId | null;
  designationOther: string | null;
  /** They can sign in with email and password. */
  hasPassword: boolean;
  /** They can sign in with Google. */
  googleLinked: boolean;
}

/**
 * The profile of the viewer passed in. The caller has already checked them
 * (requireUser() on Settings; /welcome checks getViewer() itself, because
 * requireUser() would send it to itself).
 */
export async function getAccountProfile(viewer: UserViewer): Promise<AccountProfile> {
  const user = await findUserById(viewer.userId);
  if (!user) throw new Error("The signed-in user has no record");
  const account = existingAccountFrom(user);
  return {
    name: user.name,
    email: user.email,
    dateOfBirth: user.dateOfBirth ?? null,
    country: user.country ?? null,
    region: user.region ?? null,
    designation: user.designation ?? null,
    designationOther: user.designationOther ?? null,
    hasPassword: account.hasPassword,
    googleLinked: account.providers.includes("google"),
  };
}
