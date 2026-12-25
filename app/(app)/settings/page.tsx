import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOutEverywhereAction } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { formatDayLong } from "@/lib/format";
import { WORKSPACE_NAME_MAX } from "@/lib/workspace-settings";
import { requireUser } from "@/server/auth/viewer";
import { getWorkspaceSettings } from "@/server/services/workspace";
import { DeleteAccount } from "./delete-account";
import { WorkspaceNameForm } from "./workspace-name-form";

export const metadata: Metadata = { title: "Workspace & privacy" };

const TITLE = "Workspace & privacy";

/**
 * The signed-in user's own account and workspace: rename it, sign out
 * everywhere, or delete everything. Signed-out visitors never get here
 * (proxy.ts sends them to /login, and requireUser to the demo).
 */
export default async function SettingsPage() {
  const user = await requireUser();
  const workspace = await getWorkspaceSettings();

  return (
    <>
      <PageHeader
        title={TITLE}
        description="Your account and your workspace. Only you can see the accounts, posts, analytics and inbox in it."
      />

      <div className="flex max-w-3xl flex-col gap-6">
        <Card>
          <CardHeader title="Your account" description="You sign in with Google." />
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-ink-2">Name</dt>
                <dd className="mt-0.5 font-medium">{user.name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-2">Email</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-medium break-all">
                  {user.email}
                  {user.role === "admin" ? <Badge tone="accent">Admin</Badge> : null}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Workspace"
            description={workspace.createdAt ? `Private to you. Created ${formatDayLong(workspace.createdAt.slice(0, 10))}.` : "Private to you."}
          />
          <CardBody>
            <WorkspaceNameForm name={workspace.name} maxLength={WORKSPACE_NAME_MAX} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Sign out of every device"
            description="Signs you out here and in every other browser where you're signed in. Use it if you signed in on a computer that isn't yours."
          />
          <CardBody>
            <form action={signOutEverywhereAction}>
              <Button type="submit" variant="secondary">
                <LogOut className="size-4" aria-hidden />
                Sign out everywhere
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card className="border-bad/30">
          <CardHeader title="Delete my account and data" description="Removes you and everything in your workspace from this app." />
          <CardBody className="flex flex-col gap-4 text-sm text-ink-2">
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>Your connected accounts and their encrypted tokens</li>
              <li>Your posts, drafts and schedules, and the media you uploaded</li>
              <li>Your stored analytics and inbox read markers</li>
              <li>Any Pro subscription, cancelled straight away so you&apos;re not charged again</li>
              <li>Your workspace and your account</li>
            </ul>
            <p>
              Posts already published stay on Instagram, Facebook, YouTube and X; delete them there if you want them gone. A
              security log entry recording the deletion (ids only, no content) is kept for 180 days. You can sign up again later
              and start with an empty workspace.
            </p>
            <div>
              <DeleteAccount email={user.email} />
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
