import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleDashed, ExternalLink, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { REQUIRED_ENV, appUrl, envPresence, flags } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";

export const metadata: Metadata = { title: "Setup" };

type Status = "ready" | "incomplete" | "missing" | "blocked";

interface Service {
  id: string;
  title: string;
  icon?: Platform;
  unlocks: string;
  cost: string;
  env: readonly string[];
  optionalEnv?: readonly string[];
  status: Status;
  statusNote?: string;
  steps: React.ReactNode[];
  links: { label: string; href: string }[];
}

function presenceStatus(env: readonly string[], ready: boolean, blockedBy?: string): { status: Status; note?: string } {
  if (ready) return { status: "ready" };
  const present = envPresence(env).filter((e) => e.set).length;
  if (blockedBy && present === env.length) return { status: "blocked", note: blockedBy };
  return { status: present === 0 ? "missing" : "incomplete" };
}

function StatusBadge({ status, note }: { status: Status; note?: string }) {
  switch (status) {
    case "ready":
      return (
        <Badge tone="good">
          <CircleCheck className="size-3.5" aria-hidden /> Ready
        </Badge>
      );
    case "incomplete":
      return (
        <Badge tone="warn">
          <TriangleAlert className="size-3.5" aria-hidden /> Incomplete
        </Badge>
      );
    case "blocked":
      return (
        <Badge tone="warn">
          <TriangleAlert className="size-3.5" aria-hidden /> {note ?? "Waiting on another step"}
        </Badge>
      );
    default:
      return (
        <Badge>
          <CircleDashed className="size-3.5" aria-hidden /> Not set up
        </Badge>
      );
  }
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.8em] break-all text-ink">{children}</code>;
}

export default async function SetupPage() {
  const mode = await getWorkspaceMode();
  const base = appUrl();
  const callback = (path: string) => `${base}${path}`;
  const signInReady = flags.auth();

  const platformService = (platform: Platform, extra: Partial<Service>): Service => {
    const pm = mode.platforms[platform];
    const keysReady = flags.platformApp(platform);
    let status: Status;
    let statusNote: string | undefined;
    if (pm.state === "connected") status = "ready";
    else if (keysReady && !mode.storage) {
      status = "blocked";
      statusNote = "Needs sign-in + database first";
    } else if (keysReady) {
      status = "blocked";
      statusNote = "Keys added; connect the account";
    } else status = presenceStatus(REQUIRED_ENV[platform], false).status;
    return {
      id: platform,
      title: PLATFORM_INFO[platform].name,
      icon: platform,
      env: REQUIRED_ENV[platform],
      status,
      statusNote,
      unlocks: "",
      cost: "",
      steps: [],
      links: [],
      ...extra,
    };
  };

  const encryptionInvalid = flags.encryptionKeyPresentButInvalid();
  const storageState = presenceStatus(REQUIRED_ENV.storage, mode.storage, signInReady ? undefined : "Needs sign-in first");

  const services: Service[] = [
    {
      id: "auth",
      title: "Sign-in (Google)",
      unlocks: "Locks the workspace to your Google account. Everything live depends on it, so your data is never public.",
      cost: "Free",
      env: REQUIRED_ENV.auth,
      ...presenceStatus(REQUIRED_ENV.auth, signInReady),
      steps: [
        <>In Google Cloud, create a project, set up the OAuth consent screen, then create an OAuth client ID of type “Web application”.</>,
        <>
          Add these authorised redirect URIs: <Code>{callback("/api/auth/google/callback")}</Code> and{" "}
          <Code>{callback("/api/connect/youtube/callback")}</Code>.
        </>,
        <>
          Set <Code>GOOGLE_CLIENT_ID</Code> and <Code>GOOGLE_CLIENT_SECRET</Code>, a random <Code>AUTH_SECRET</Code> (
          <Code>openssl rand -base64 32</Code>), and <Code>ALLOWED_EMAILS</Code> to your email (comma-separate several).
        </>,
      ],
      links: [{ label: "Google Cloud credentials", href: "https://console.cloud.google.com/apis/credentials" }],
    },
    {
      id: "storage",
      title: "Database (MongoDB) and token encryption",
      unlocks: "Saves posts, drafts, analytics history and connected accounts. Platform tokens are encrypted before they're stored.",
      cost: "Free: MongoDB Atlas M0 cluster",
      env: REQUIRED_ENV.storage,
      optionalEnv: ["MONGODB_DB"],
      status: encryptionInvalid ? "incomplete" : storageState.status,
      statusNote: storageState.note,
      steps: [
        <>Create a free M0 cluster in MongoDB Atlas and a database user.</>,
        <>
          Under Network Access allow <Code>0.0.0.0/0</Code> (Vercel functions don&apos;t have fixed IPs), then copy the connection
          string into <Code>MONGODB_URI</Code>.
        </>,
        <>
          Set <Code>TOKEN_ENCRYPTION_KEY</Code> to <Code>openssl rand -base64 32</Code>. Keep it safe: changing it means
          reconnecting every account.
          {encryptionInvalid ? <span className="mt-1 block text-bad">The current key isn&apos;t 32 bytes of base64.</span> : null}
        </>,
      ],
      links: [{ label: "MongoDB Atlas", href: "https://cloud.mongodb.com/" }],
    },
    {
      id: "media",
      title: "Media uploads (Cloudinary)",
      unlocks: "Stores images and videos for your posts. Instagram and YouTube need media at a public URL to publish.",
      cost: "Free plan",
      env: REQUIRED_ENV.media,
      optionalEnv: ["CLOUDINARY_FOLDER"],
      ...presenceStatus(REQUIRED_ENV.media, mode.media, signInReady ? undefined : "Needs sign-in first"),
      steps: [
        <>Copy the cloud name, API key and API secret from the Cloudinary dashboard. Uploads are signed by this app, so no upload preset is needed.</>,
      ],
      links: [{ label: "Cloudinary console", href: "https://console.cloudinary.com/" }],
    },
    {
      id: "scheduler",
      title: "Exact-time scheduling (Upstash QStash)",
      unlocks: "Publishes scheduled posts at the minute you pick. Without it, due posts go out with the daily job.",
      cost: "Free plan",
      env: REQUIRED_ENV.scheduler,
      optionalEnv: ["QSTASH_URL"],
      ...presenceStatus(REQUIRED_ENV.scheduler, mode.scheduler, mode.storage ? undefined : "Needs the database first"),
      steps: [
        <>In the Upstash console open QStash and copy the token and both signing keys.</>,
        <>
          If the console shows a regional QStash URL, also set <Code>QSTASH_URL</Code>. Scheduled posts call{" "}
          <Code>{callback("/api/publish")}</Code>.
        </>,
      ],
      links: [{ label: "Upstash console", href: "https://console.upstash.com/qstash" }],
    },
    {
      id: "cron",
      title: "Daily job",
      unlocks: "Once a day: syncs analytics, refreshes tokens, and publishes any due posts (the fallback when QStash isn't set).",
      cost: "Free: Vercel cron (once a day on the Hobby plan)",
      env: REQUIRED_ENV.cron,
      ...presenceStatus(REQUIRED_ENV.cron, envPresence(REQUIRED_ENV.cron).every((e) => e.set)),
      steps: [
        <>
          Set <Code>CRON_SECRET</Code> to a random string (<Code>openssl rand -base64 32</Code>). Vercel sends it with each run of{" "}
          <Code>/api/cron/daily</Code>, and the job refuses calls without it.
        </>,
      ],
      links: [{ label: "Vercel cron docs", href: "https://vercel.com/docs/cron-jobs" }],
    },
    platformService("instagram", {
      unlocks: "Instagram analytics, comments and DMs, and publishing photos, carousels, Reels and Stories (Stories need a business account). Needs a professional (business or creator) account.",
      cost: "Free",
      steps: [
        <>
          In Meta for Developers create a Business app with the use case “Manage messaging &amp; content on Instagram”, and add the
          permissions <Code>instagram_business_basic</Code>, <Code>instagram_business_content_publish</Code>,{" "}
          <Code>instagram_business_manage_comments</Code>, <Code>instagram_business_manage_messages</Code> and{" "}
          <Code>instagram_business_manage_insights</Code>.
        </>,
        <>
          Under “Business login settings” register the redirect URI <Code>{callback("/api/connect/instagram/callback")}</Code> exactly
          (check that no trailing slash was added).
        </>,
        <>
          Copy the Instagram app ID and secret from “API setup with Instagram login” (not the Meta app ID) into{" "}
          <Code>INSTAGRAM_APP_ID</Code> and <Code>INSTAGRAM_APP_SECRET</Code>. The app can stay in development mode because it only
          manages your own accounts.
        </>,
        <>
          Make each account a professional account, add it under App roles → Instagram testers, and accept the invite in the Instagram
          app (Settings → Apps and websites). For DMs, turn on Settings → Privacy → Messages → Connected tools → Allow access to messages.
        </>,
      ],
      links: [{ label: "Meta for Developers", href: PLATFORM_INFO.instagram.developerConsoleUrl }],
    }),
    platformService("facebook", {
      unlocks: "Facebook Page analytics, comments and Messenger, and publishing posts, photos and videos.",
      cost: "Free",
      optionalEnv: ["FACEBOOK_PAGE_ID", "FACEBOOK_LOGIN_CONFIG_ID", "META_GRAPH_VERSION"],
      steps: [
        <>
          In the same or another Business app, add the use case “Manage everything on your Page”, then add the permissions{" "}
          <Code>pages_read_engagement</Code>, <Code>pages_manage_posts</Code>, <Code>pages_read_user_content</Code>,{" "}
          <Code>pages_manage_engagement</Code>, <Code>read_insights</Code>, <Code>pages_messaging</Code> and{" "}
          <Code>pages_manage_metadata</Code>.
        </>,
        <>
          Under Facebook Login for Business → Settings register the redirect URI <Code>{callback("/api/connect/facebook/callback")}</Code>,
          and set <Code>FACEBOOK_APP_ID</Code> and <Code>FACEBOOK_APP_SECRET</Code> from App settings → Basic.
        </>,
        <>
          Every Page you grant is added as its own account. Set <Code>FACEBOOK_PAGE_ID</Code> only to limit it to one Page. Optionally
          create a login Configuration and put its id in <Code>FACEBOOK_LOGIN_CONFIG_ID</Code>.
        </>,
      ],
      links: [{ label: "Meta for Developers", href: PLATFORM_INFO.facebook.developerConsoleUrl }],
    }),
    platformService("youtube", {
      unlocks: "Channel analytics, comment replies and video uploads.",
      cost: "Free (daily API quota)",
      steps: [
        <>Uses the same Google OAuth client as sign-in. Enable “YouTube Data API v3” and “YouTube Analytics API” in that project.</>,
        <>
          Add the YouTube scopes to the consent screen. If the app stays in “Testing”, Google expires its refresh tokens after 7 days,
          so publish the app (unverified is fine for your own use) to stay connected.
        </>,
        <>
          Until the project passes YouTube&apos;s free API audit, YouTube makes every upload private whatever privacy you choose.
          Request the audit from the YouTube API Services form if you want public uploads.
        </>,
      ],
      links: [{ label: "Google Cloud API library", href: "https://console.cloud.google.com/apis/library" }],
    }),
    platformService("x", {
      unlocks: "Publishing posts to X. Live X analytics and mentions need paid reads switched on.",
      cost: "Paid per request: posting costs about a cent per post, reading costs per post read",
      optionalEnv: ["X_ENABLE_READS"],
      steps: [
        <>
          In the X developer portal create a project and app, turn on OAuth 2.0 (Web App, confidential client), and register{" "}
          <Code>{callback("/api/connect/x/callback")}</Code>.
        </>,
        <>
          Set <Code>X_CLIENT_ID</Code> and <Code>X_CLIENT_SECRET</Code>, and buy API credits. Set <Code>X_ENABLE_READS=true</Code> only if
          you want live X analytics and mentions, which cost money per post read.
        </>,
      ],
      links: [{ label: "X developer portal", href: PLATFORM_INFO.x.developerConsoleUrl }],
    }),
  ];

  const readyCount = services.filter((s) => s.status === "ready").length;

  return (
    <>
      <PageHeader
        title="Setup"
        description="What's connected, what's still demo, and how to switch each part to live. Keys go in your Vercel project's environment variables; this page only shows whether each one is set."
        actions={<Badge tone={readyCount === services.length ? "good" : "neutral"}>{`${readyCount} of ${services.length} ready`}</Badge>}
      />

      <Card className="mb-6 p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-2">Workspace</dt>
            <dd className="mt-0.5 font-semibold">{mode.storage ? "Live: data is saved" : "Demo: nothing is saved"}</dd>
          </div>
          <div>
            <dt className="text-ink-2">Public URL</dt>
            <dd className="mt-0.5 font-mono text-[13px] break-all">{base}</dd>
          </div>
          <div>
            <dt className="text-ink-2">Change the public URL</dt>
            <dd className="mt-0.5">
              Set <Code>APP_URL</Code> if you use a custom domain. Redirect URIs below follow it.
            </dd>
          </div>
        </dl>
      </Card>

      <ol className="flex flex-col gap-4">
        {services.map((s, i) => {
          const presence = envPresence(s.env);
          const optional = envPresence(s.optionalEnv ?? []);
          return (
            <li key={s.id} id={s.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {s.icon ? (
                      <PlatformIcon platform={s.icon} size={28} />
                    ) : (
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-ink-2">
                        {i + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-semibold">{s.title}</h2>
                      <p className="mt-0.5 max-w-2xl text-sm text-ink-2">{s.unlocks}</p>
                      <p className="mt-1 text-xs text-ink-3">Cost: {s.cost}</p>
                    </div>
                  </div>
                  <StatusBadge status={s.status} note={s.statusNote} />
                </div>

                <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_16rem]">
                  <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-ink-2 marker:text-ink-3">
                    {s.steps.map((step, n) => (
                      <li key={n}>{step}</li>
                    ))}
                  </ol>
                  <div className="flex flex-col gap-3">
                    <ul className="flex flex-col gap-1.5" aria-label={`${s.title} environment variables`}>
                      {presence.map((e) => (
                        <li key={e.name} className="flex items-center gap-2 font-mono text-xs">
                          {e.set ? (
                            <CircleCheck className="size-3.5 text-good" aria-label="set" />
                          ) : (
                            <CircleDashed className="size-3.5 text-ink-3" aria-label="not set" />
                          )}
                          {e.name}
                        </li>
                      ))}
                      {optional.map((e) => (
                        <li key={e.name} className="flex items-center gap-2 font-mono text-xs text-ink-3">
                          {e.set ? (
                            <CircleCheck className="size-3.5 text-good" aria-label="set" />
                          ) : (
                            <CircleDashed className="size-3.5" aria-label="not set" />
                          )}
                          {e.name} <span className="font-sans">(optional)</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-col gap-1">
                      {s.links.map((l) => (
                        <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-accent-text hover:underline">
                          {l.label}
                          <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      ))}
                      {s.icon ? (
                        <Link href="/accounts?connect=1" className="text-sm text-accent-text hover:underline">
                          Connect on the Accounts page
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>
    </>
  );
}
