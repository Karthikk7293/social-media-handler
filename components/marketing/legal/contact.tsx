import type { LegalInfo } from "@/lib/site";

/** "email us at x@y" or "ask on the project's GitHub issues page", as an inline link. */
export function ContactLink({ info }: { info: LegalInfo }) {
  return info.contactEmail ? (
    <>
      email us at <a href={info.contactHref}>{info.contactLabel}</a>
    </>
  ) : (
    <>
      ask on <a href={info.contactHref}>{info.contactLabel}</a>
    </>
  );
}
