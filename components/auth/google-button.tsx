import { Info } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { GoogleMark } from "./google-mark";

const BUTTON = buttonClass("secondary", "md", "h-11 w-full gap-3 text-[15px] shadow-xs hover:border-line-strong");

/**
 * The one way in: Google. Sign-in and sign-up share the same flow (a first
 * sign-in creates the workspace). Until this site's sign-in keys are set the
 * button stays on the page but is off, with the reason right under it.
 */
export function GoogleButton({ label, next, enabled }: { label: string; next: string; enabled: boolean }) {
  if (!enabled) {
    return (
      <div className="mt-6">
        <button type="button" disabled aria-describedby="google-off" className={BUTTON}>
          <GoogleMark />
          {label}
        </button>
        <p id="google-off" className="mt-3 flex gap-2 text-xs leading-relaxed text-ink-3">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>Google sign-in turns on once this site&apos;s sign-in keys are added. Until then, try the interactive demo.</span>
        </p>
      </div>
    );
  }
  return (
    <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className={`${BUTTON} mt-6`}>
      <GoogleMark />
      {label}
    </a>
  );
}
