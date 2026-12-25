import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { InteractiveDemo } from "@/components/demo/interactive-demo";
import { RevealOnScroll } from "@/components/demo/reveal-on-scroll";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { buttonClass } from "@/components/ui/button";
import { safeReturnTo } from "@/server/auth/return-to";
import { getViewer } from "@/server/auth/viewer";
import "../landing.css";

export const metadata = publicPageMetadata({
  title: "Interactive demo",
  description:
    "Try the content calendar, composer, inbox and analytics of Social Media Handler in your browser, with sample data from a demo shop and nothing posted.",
  path: "/demo",
});

/** Where signing in leads when the visitor didn't come from an app page. */
const DEFAULT_NEXT = "/dashboard";
const BIG = "h-11 px-5 text-[15px]";

/** The app page the visitor asked for (?next=, set by proxy.ts), so signing in brings them back to it. Never this page. */
function nextPath(value: string | string[] | undefined): string {
  const next = safeReturnTo(typeof value === "string" ? value : null, DEFAULT_NEXT);
  const path = next.split(/[?#]/)[0];
  return path === "/demo" || path.startsWith("/demo/") ? DEFAULT_NEXT : next;
}

function Actions({ signedIn, next }: { signedIn: boolean; next: string }) {
  if (signedIn) {
    return (
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={next} className={buttonClass("primary", "md", BIG)}>
          Open your dashboard
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }
  const query = next === DEFAULT_NEXT ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      <Link href={`/signup${query}`} className={buttonClass("primary", "md", BIG)}>
        Sign up free
        <ArrowRight className="size-4" aria-hidden />
      </Link>
      <Link href={`/login${query}`} className={buttonClass("secondary", "md", BIG)}>
        Sign in
      </Link>
    </div>
  );
}

/**
 * The interactive demo: what signed-out visitors see instead of the app (proxy.ts and
 * requireUser() send them here, with the page they asked for as ?next=). Sample data only;
 * nothing is saved or posted. Public and indexable.
 */
export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const next = nextPath((await searchParams).next);
  const signedIn = (await getViewer())?.kind === "user";

  return (
    <>
      <section aria-labelledby="demo-title" className="relative isolate overflow-hidden">
        <div aria-hidden className="lp-hero-glow absolute inset-0 -z-10" />
        <div className="mx-auto max-w-6xl px-5 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold text-accent-text">Interactive demo</p>
            <h1 id="demo-title" className="mt-2 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              See Social Media Handler in action
            </h1>
            <p className="mt-5 text-lg text-pretty text-ink-2">
              Everything below is an interactive demo with sample data from a demo shop, so try anything: nothing is
              ever posted.
            </p>
            <Actions signedIn={signedIn} next={next} />
          </div>
        </div>
      </section>

      <RevealOnScroll>
        <InteractiveDemo />

        <section aria-labelledby="demo-cta-title" className="px-5 py-20 sm:py-24" data-reveal="">
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="demo-cta-title" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Use it with your own accounts
            </h2>
            <p className="mt-4 text-lg text-pretty text-ink-2">
              {signedIn
                ? "You're signed in, so your own private workspace is one click away."
                : "It's free: sign up with Google or your email, and your account gets its own private workspace."}
            </p>
            <Actions signedIn={signedIn} next={next} />
          </div>
        </section>
      </RevealOnScroll>
    </>
  );
}
