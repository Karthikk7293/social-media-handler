import type { LegalInfo } from "@/lib/site";

/**
 * "email us at x@y" or "ask on the project's GitHub issues page", as an inline link.
 * `to="support"` says "email support at x@y" instead, for pages written without "we" and "us".
 */
export function ContactLink({ info, to = "us" }: { info: LegalInfo; to?: "us" | "support" }) {
  return info.contactEmail ? (
    <>
      email {to} at <a href={info.contactHref}>{info.contactLabel}</a>
    </>
  ) : (
    <>
      ask on <a href={info.contactHref}>{info.contactLabel}</a>
    </>
  );
}
