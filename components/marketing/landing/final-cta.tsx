import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** The closing call to action, on an accent panel. */
export function FinalCta({ secondary }: { secondary: { href: string; label: string } }) {
  const button = "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-[15px] font-medium whitespace-nowrap transition-colors";
  return (
    <section aria-labelledby="cta-title" className="px-5 py-20 sm:py-24">
      <div className="lp-on-accent reveal relative isolate mx-auto max-w-6xl overflow-hidden rounded-3xl bg-accent px-6 py-14 text-center text-accent-ink sm:px-12 sm:py-16">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(255,255,255,0.22),transparent_70%)]"
        />
        <h2 id="cta-title" className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Start with the demo. Connect when you&rsquo;re ready.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-pretty text-accent-ink/85">
          Every screen works with sample data until you add your first account. Nothing is posted until you say so.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className={cn(button, "bg-accent-ink text-accent hover:bg-accent-ink/90")}>
            Get started
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          {/* A plain link: the demo entry sets a cookie, so it must only run when clicked, never on prefetch. */}
          <a href={secondary.href} className={cn(button, "border border-accent-ink/40 text-accent-ink hover:bg-accent-ink/10")}>
            {secondary.label}
          </a>
        </div>
      </div>
    </section>
  );
}
