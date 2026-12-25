"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState, type Ref } from "react";
import { ArrowRight, Check, CircleAlert, CircleCheck, Info, LoaderCircle } from "lucide-react";
import { joinWaitlistAction } from "@/app/actions/signup";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { PLANS, planById, type PlanId } from "@/lib/pricing";
// Types only: the schema module builds a zod schema at load time, which shouldn't ship to the browser.
import type { SignupState } from "@/lib/waitlist-schema";
import { AuthField, fieldAria } from "./auth-field";

interface SignupFormProps {
  /** From ?plan=, else Pro. */
  defaultPlan: PlanId;
  accountRanges: readonly { value: string; label: string }[];
  /** Name of the hidden honeypot input. */
  honeypotName: string;
  /** False when this deployment has no database, so sign-ups aren't stored. */
  saving: boolean;
  /** Where to look around with sample data: /demo when the app is live, the open demo otherwise. */
  demoHref: string | null;
}

const linkClass = "font-medium text-accent-text underline-offset-2 hover:underline";

function PlanSummary({ planId }: { planId: string }) {
  const plan = planById(planId) ?? PLANS[0];
  return (
    <div className="mt-6 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">{plan.name} plan</p>
        {plan.recommended ? <Badge tone="accent">Recommended</Badge> : null}
        <Link href="/pricing" className="ml-auto text-xs font-medium text-accent-text underline-offset-2 hover:underline">
          Compare plans
        </Link>
      </div>
      <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>
      <ul className="mt-3 flex flex-col gap-1.5 text-sm">
        {plan.highlights.slice(0, 3).map((h) => (
          <li key={h} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            {h}
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-line pt-3 text-xs text-ink-3">Billing isn&apos;t live yet, so nothing is charged.</p>
    </div>
  );
}

function SignupDone({
  demo,
  email,
  demoHref,
  headingRef,
}: {
  demo: boolean;
  email: string;
  demoHref: string | null;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <div>
      <span
        className={
          demo
            ? "flex size-11 items-center justify-center rounded-full bg-warn-soft text-warn-ink"
            : "flex size-11 items-center justify-center rounded-full bg-good-soft text-good"
        }
      >
        {demo ? <Info className="size-5" aria-hidden /> : <CircleCheck className="size-5" aria-hidden />}
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="mt-5 text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
        {demo ? "Sign-ups aren't being saved yet" : "You're on the list"}
      </h1>
      <div role="status" className="mt-3 flex flex-col gap-3 text-ink-2">
        {demo ? (
          <p>
            Thanks for trying it. Sign-ups aren&apos;t being saved on this deployment yet, so your details weren&apos;t stored
            and you&apos;re not on the list. Nothing was sent or charged.
          </p>
        ) : (
          <>
            <p>
              We&apos;ll email <strong className="font-medium break-all text-ink">{email}</strong> when your account is ready.
            </p>
            <p>Accounts open in stages, and nothing is charged.</p>
          </>
        )}
      </div>
      <div className="mt-8 flex flex-col gap-2">
        {demoHref ? (
          // A plain link: /demo sets a cookie, so it must only run when clicked, never on a <Link> prefetch.
          <a href={demoHref} className={buttonClass("primary", "md", "h-11 w-full")}>
            Look around the demo workspace
            <ArrowRight className="size-4" aria-hidden />
          </a>
        ) : null}
        <Link href="/faq" className={buttonClass(demoHref ? "secondary" : "primary", "md", "h-11 w-full")}>
          Read the FAQ
        </Link>
        <Link href="/" className={buttonClass("ghost", "md", "h-11 w-full")}>
          Back to the home page
        </Link>
      </div>
    </div>
  );
}

/** The early-access form on /signup. Joining the list never opens the workspace. */
export function SignupForm({ defaultPlan, accountRanges, honeypotName, saving, demoHref }: SignupFormProps) {
  const [state, formAction, pending] = useActionState(joinWaitlistAction, null as SignupState);
  const failed = state && !state.ok ? state : null;
  const values = failed?.values;
  const errors = failed?.fieldErrors ?? {};

  const [plan, setPlan] = useState<string>(defaultPlan);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  // After a submit: focus the first field with a problem, or the success heading.
  useEffect(() => {
    if (!state) return;
    if (state.ok) doneRef.current?.focus();
    else formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state]);

  if (state?.ok) return <SignupDone demo={state.demo} email={state.email} demoHref={demoHref} headingRef={doneRef} />;

  return (
    <div>
      <Badge tone="accent">Early access</Badge>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Get early access</h1>
      <p className="mt-2 text-ink-2">
        Accounts open in stages. Join the list and we&apos;ll email you when yours is ready. Nothing is charged.
      </p>

      <PlanSummary planId={plan} />

      <form ref={formRef} action={formAction} className="mt-6 flex flex-col gap-4">
        {failed?.error ? (
          <p role="alert" className="flex gap-2 rounded-lg border border-bad/20 bg-bad-soft p-3 text-sm text-bad">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {failed.error}
          </p>
        ) : null}

        <AuthField id={id("name")} label="Your name" error={errors.name}>
          <Input
            id={id("name")}
            name="name"
            autoComplete="name"
            required
            maxLength={100}
            defaultValue={values?.name ?? ""}
            {...fieldAria(id("name"), errors.name)}
          />
        </AuthField>

        <AuthField id={id("email")} label="Work email" error={errors.email}>
          <Input
            id={id("email")}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            required
            maxLength={254}
            placeholder="you@company.com"
            defaultValue={values?.email ?? ""}
            {...fieldAria(id("email"), errors.email)}
          />
        </AuthField>

        <AuthField id={id("company")} label="Company" optional error={errors.company}>
          <Input
            id={id("company")}
            name="company"
            autoComplete="organization"
            maxLength={120}
            defaultValue={values?.company ?? ""}
            {...fieldAria(id("company"), errors.company)}
          />
        </AuthField>

        <div className="grid gap-4 sm:grid-cols-2">
          <AuthField id={id("accounts")} label="Social accounts you manage" error={errors.accounts}>
            <Select
              id={id("accounts")}
              name="accounts"
              required
              defaultValue={values?.accounts ?? ""}
              {...fieldAria(id("accounts"), errors.accounts)}
            >
              <option value="" disabled>
                Choose…
              </option>
              {accountRanges.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </AuthField>

          <AuthField id={id("plan")} label="Plan" error={errors.plan}>
            <Select
              id={id("plan")}
              name="plan"
              defaultValue={values?.plan ?? defaultPlan}
              onChange={(e) => setPlan(e.target.value)}
              {...fieldAria(id("plan"), errors.plan)}
            >
              {PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </AuthField>
        </div>

        <div>
          <label htmlFor={id("agree")} className="flex items-start gap-2.5 text-sm text-ink-2">
            <input
              id={id("agree")}
              name="agree"
              type="checkbox"
              value="yes"
              required
              defaultChecked={values?.agree ?? false}
              className="mt-0.5 size-4 shrink-0 accent-accent"
              {...fieldAria(id("agree"), errors.agree)}
            />
            <span>
              I agree to the{" "}
              <Link href="/terms" target="_blank" className={linkClass}>
                Terms of service
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>{" "}
              and{" "}
              <Link href="/privacy" target="_blank" className={linkClass}>
                Privacy policy
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>
              .
            </span>
          </label>
          {errors.agree ? (
            <p id={`${id("agree")}-error`} className="mt-1.5 pl-6.5 text-xs text-bad">
              {errors.agree}
            </p>
          ) : null}
        </div>

        {/* Honeypot: hidden from people and screen readers; bots that fill every field fill this one. */}
        <div aria-hidden className="absolute -left-[10000px] size-px overflow-hidden">
          <label htmlFor={id("hp")}>Leave this field empty</label>
          <input id={id("hp")} name={honeypotName} type="text" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" />
        </div>

        {!saving ? (
          <p className="flex gap-2 rounded-lg border border-warn/40 bg-warn-soft p-3 text-sm text-ink">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            Sign-ups aren&apos;t being saved on this deployment yet. You can still try the form.
          </p>
        ) : null}

        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "mt-1 h-11 w-full text-[15px]")}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              Joining…
            </>
          ) : (
            <>
              Join the early-access list
              <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </button>
      </form>

      <p className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        Already have access?{" "}
        <Link href="/login" className={linkClass}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
