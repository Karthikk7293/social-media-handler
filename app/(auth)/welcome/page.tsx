import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { DeleteAccount } from "@/app/(app)/settings/delete-account";
import { WelcomeForm } from "@/components/auth/welcome-form";
import { Button } from "@/components/ui/button";
import { calendarDateIn, COUNTRIES, FEATURED_COUNTRIES, latestBirthDateFor, MIN_AGE, type ProfileField } from "@/lib/profile";
import { afterWelcomePath } from "@/server/auth/sign-in-rules";
import { getViewer } from "@/server/auth/viewer";
import { getAccountProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Finish your profile", robots: { index: false, follow: false } };

/**
 * After a Google sign-up (or when Google took over an unconfirmed sign-up):
 * the date of birth, 18 or older, before the app opens, and the optional
 * details. The app layout sends anyone without one here. It doesn't use
 * requireUser(), which would send it to itself.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = afterWelcomePath(typeof params.next === "string" ? params.next : null);
  const viewer = await getViewer();
  if (viewer?.kind !== "user") redirect(viewer ? "/setup" : `/login?next=${encodeURIComponent("/welcome")}`);
  if (!viewer.needsProfile) redirect(next);

  const profile = await getAccountProfile(viewer);
  const initial: Partial<Record<ProfileField, string>> = {
    name: profile.name ?? "",
    country: profile.country ?? "",
    region: profile.region ?? "",
    designation: profile.designation ?? "",
    designationOther: profile.designationOther ?? "",
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">One more step</h1>
      <p className="mt-2 mb-6 text-ink-2">
        You&apos;re signed in as <span className="font-medium break-all text-ink">{profile.email}</span>. Social Media Handler is for people{" "}
        {MIN_AGE} and older, so we ask for your date of birth once. The rest is optional.
      </p>

      <WelcomeForm
        lists={{ countries: COUNTRIES, featured: FEATURED_COUNTRIES }}
        maxDateOfBirth={latestBirthDateFor(calendarDateIn(new Date()))}
        next={next}
        initial={initial}
      />

      <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-sm text-ink-2">
        <p>Not now? Sign out and come back later, or delete the account if you don&apos;t want it.</p>
        <div className="flex flex-wrap gap-2">
          <form action={signOutAction}>
            <Button type="submit" variant="secondary">
              <LogOut className="size-4" aria-hidden />
              Sign out
            </Button>
          </form>
          <DeleteAccount email={profile.email} />
        </div>
      </div>
    </div>
  );
}
