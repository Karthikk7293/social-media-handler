import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Info, Settings } from "lucide-react";
import { GoogleMark } from "@/components/auth/google-mark";
import { buttonClass } from "@/components/ui/button";
import { planById } from "@/lib/pricing";
import { legalInfo } from "@/lib/site";
import { safeReturnTo } from "@/server/auth/return-to";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create your free Social Media Handler workspace with your Google account.",
  robots: { index: false, follow: false },
};

const linkClass = "font-medium underline underline-offset-2";

/**
 * Sign-up is open: the first Google sign-in creates the person's own private
 * workspace (same flow as /login). While the app isn't configured there's
 * nothing to sign up to, so it points to the interactive demo instead.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnTo(typeof params.next === "string" ? params.next : null);
  const plan = planById(typeof params.plan === "string" ? params.plan : null)?.id ?? "free";
  const live = flags.live();

  if (live && (await getViewer())?.kind === "user") redirect(next);

  const legal = legalInfo();
  const planNote =
    plan === "pro" ? (
      "Billing isn't live yet, so you start on Free with every feature open. Nothing is charged."
    ) : plan === "enterprise" ? (
      <>
        For Enterprise, sign up to try it, then{" "}
        <a href={legal.contactHref} className={linkClass}>
          get in touch
        </a>{" "}
        about seats, roles and invoicing.
      </>
    ) : null;

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Create your workspace</h1>

      {live ? (
        <>
          <p className="mt-2 text-ink-2">
            Sign up with Google. You get your own private workspace: nobody else can see your accounts, posts, analytics or inbox.
          </p>
          {planNote ? (
            <p className="mt-6 flex gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm text-ink-2">
              <Info className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              <span>{planNote}</span>
            </p>
          ) : null}
          <a
            href={`/api/auth/google?next=${encodeURIComponent(next)}`}
            className={buttonClass("secondary", "md", "mt-6 h-11 w-full gap-3 text-[15px] shadow-xs hover:border-line-strong")}
          >
            <GoogleMark />
            Sign up with Google
          </a>
          <p className="mt-3 text-xs text-ink-3">Free to start. Your social accounts are connected later, one at a time.</p>
          <Link href="/demo" className={buttonClass("ghost", "md", "mt-4 h-11 w-full")}>
            See the interactive demo first
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-ink-2">
            Sign-up isn&apos;t open yet: the app isn&apos;t connected to its sign-in and database. Until then, the interactive demo
            shows how it works.
          </p>
          <Link href="/demo" className={buttonClass("primary", "md", "mt-6 h-11 w-full")}>
            Open the interactive demo
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link href="/setup" className={buttonClass("secondary", "md", "mt-2 h-11 w-full")}>
            <Settings className="size-4" aria-hidden />
            See what&apos;s needed to go live
          </Link>
        </>
      )}

      <p className="mt-5 text-xs leading-relaxed text-ink-3">
        By continuing, you agree to the{" "}
        <Link href="/terms" className="font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
          Terms of service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
          Privacy policy
        </Link>
        .
      </p>

      <p className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        Already have an account?{" "}
        <Link
          href={next === "/dashboard" ? "/login" : `/login?next=${encodeURIComponent(next)}`}
          className="font-medium text-accent-text underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
