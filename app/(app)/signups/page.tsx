import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, UserPlus } from "lucide-react";
import { LocalTime } from "@/components/posts/local-time";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ForbiddenError, UnauthorizedError, requirePermission } from "@/server/auth/viewer";
import { PLANS, planById } from "@/lib/pricing";
import { listWaitlist, type WaitlistOverview } from "@/server/services/waitlist";
import { ACCOUNT_RANGES } from "@/lib/waitlist-schema";

export const metadata: Metadata = { title: "Sign-ups" };

const LIMIT = 500;

const accountLabel = (value: string) => ACCOUNT_RANGES.find((r) => r.value === value)?.label ?? value;

function Notice({ icon, title, description, action }: { icon: React.ReactNode; title: string; description: string; action?: React.ReactNode }) {
  return (
    <Card>
      <EmptyState icon={icon} title={title} description={description} action={action} />
    </Card>
  );
}

function PlanTiles({ overview }: { overview: WaitlistOverview }) {
  const tiles = [{ id: "total", label: "Everyone", count: overview.total }, ...PLANS.map((p) => ({ id: p.id, label: p.name, count: overview.byPlan[p.id] ?? 0 }))];
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.id} className="rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-ink-2">{t.label}</p>
          <p className="tabular mt-1 text-2xl font-semibold tracking-tight">{t.count.toLocaleString("en")}</p>
        </div>
      ))}
    </div>
  );
}

function SignupTable({ overview }: { overview: WaitlistOverview }) {
  const { entries, total } = overview;
  return (
    <Card>
      <CardHeader
        title="Newest first"
        description={entries.length < total ? `Showing the newest ${entries.length.toLocaleString("en")} of ${total.toLocaleString("en")}.` : undefined}
      />
      <div className="mt-4 overflow-x-auto border-t border-line">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="bg-surface-2 text-xs text-ink-2">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-medium">Joined</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Name</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Email</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Company</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Accounts</th>
              <th scope="col" className="px-5 py-2.5 font-medium">Plan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((e) => {
              const plan = planById(e.plan);
              return (
                <tr key={e.id} className="align-top">
                  <td className="px-5 py-3 whitespace-nowrap text-ink-2">
                    <LocalTime iso={e.createdAt} style="datetime" />
                  </td>
                  <td className="px-3 py-3 font-medium text-ink">{e.name}</td>
                  <td className="px-3 py-3">
                    <a href={`mailto:${e.email}`} className="break-all text-accent-text underline-offset-2 hover:underline">
                      {e.email}
                    </a>
                  </td>
                  <td className="px-3 py-3 text-ink-2">{e.company ?? "—"}</td>
                  <td className="tabular px-3 py-3 whitespace-nowrap text-ink-2">{accountLabel(e.accounts)}</td>
                  <td className="px-5 py-3">
                    <Badge tone={plan?.recommended ? "accent" : "neutral"}>{plan?.name ?? e.plan}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/**
 * The early-access list: other people's names and emails, so admins only.
 * Everyone else gets the 404 page. listWaitlist() checks again by itself.
 */
export default async function SignupsPage() {
  await requirePermission("signups:view");

  const header = (
    <PageHeader
      title="Sign-ups"
      description="People who joined the early-access list from /signup. Joining doesn't let anyone sign in: add an address to ALLOWED_EMAILS to invite them."
      actions={
        <Link href="/signup" className={buttonClass("secondary", "md")}>
          <UserPlus className="size-4" aria-hidden />
          Open the sign-up page
        </Link>
      }
    />
  );

  let overview: WaitlistOverview;
  try {
    overview = await listWaitlist(LIMIT);
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) throw err;
    console.error("[signups] couldn't read the list:", err instanceof Error ? err.name : "unknown error");
    return (
      <>
        {header}
        <Notice
          icon={<CircleAlert className="size-6 text-bad" aria-hidden />}
          title="Couldn't read the sign-ups"
          description="The database didn't answer. Check MONGODB_URI on the Setup page and try again."
          action={
            <Link href="/setup#auth" className={buttonClass("secondary", "md")}>
              Open Setup
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      {header}
      {overview.total === 0 ? (
        <Notice
          icon={<UserPlus className="size-6" aria-hidden />}
          title="No sign-ups yet"
          description="When someone joins the early-access list, they'll show up here with the plan they picked."
        />
      ) : (
        <>
          <PlanTiles overview={overview} />
          <SignupTable overview={overview} />
        </>
      )}
    </>
  );
}
