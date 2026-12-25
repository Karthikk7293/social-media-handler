import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleDashed, ExternalLink, Info, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { MIN_AUTH_SECRET_LENGTH } from "@/server/auth/requirements";
import { requirePermission } from "@/server/auth/viewer";
import { WEBHOOK_EVENTS } from "@/server/billing/state";
import { REQUIRED_ENV, appUrl, config, envPresence, flags, razorpayKeyMode } from "@/server/env";
import { checkPlanPrices } from "@/server/services/billing";
import { proPriceOptions } from "@/lib/billing";
import { formatPrice } from "@/lib/pricing";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";

export const metadata: Metadata = { title: "Setup" };

type Status = "ready" | "incomplete" | "missing" | "blocked";

interface Service {
  id: string;
  /** Older links point at these anchors too (e.g. #storage for step 1). */
  aliases?: string[];
  title: string;
  icon?: Platform;
  unlocks: string;
  cost: string;
  env: readonly string[];
  optionalEnv?: readonly string[];
  status: Status;
  statusNote?: string;
  steps: React.ReactNode[];
  /** A callout under the steps. */
  note?: React.ReactNode;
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
          <CircleCheck className="size-3.5" aria-hidden /> {note ? `Ready: ${note}` : "Ready"}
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

function Problem({ children }: { children: React.ReactNode }) {
  return <span className="mt-1 block text-bad">{children}</span>;
}

const NEEDS_STEP_ONE = "Needs sign-in and database first";

/**
 * Which keys are set and how to set the rest. Admins only once the app is
 * live (everyone while it isn't: this page is how the owner configures it).
 * Shows env var names and whether each is set, never a value.
 */
export default async function SetupPage() {
  await requirePermission("setup:view");

  const base = appUrl();
  const callback = (path: string) => `${base}${path}`;
  const live = flags.live();

  const platformService = (platform: Platform, extra: Partial<Service>): Service => {
    const keysReady = flags.platformApp(platform);
    let status: Status;
    let statusNote: string | undefined;
    if (keysReady && live) status = "ready";
    else if (keysReady) {
      status = "blocked";
      statusNote = NEEDS_STEP_ONE;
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

  const weakSecret = flags.authSecretPresentButWeak();
  const emailFromInvalid = flags.emailFromPresentButInvalid();
  const emailStatus = presenceStatus(REQUIRED_ENV.email, flags.email(), live ? undefined : NEEDS_STEP_ONE);
  const encryptionInvalid = flags.encryptionKeyPresentButInvalid();
  const stepOne = presenceStatus(REQUIRED_ENV.auth, live);

  // Payments: the three Razorpay keys plus at least one plan id.
  const rzp = config();
  const rzpMode = razorpayKeyMode();
  const keyIdInvalid = Boolean(rzp.razorpayKeyId) && !rzpMode;
  const planSet = envPresence(REQUIRED_ENV.paymentPlans).some((e) => e.set);
  const paymentKeysSet = envPresence(REQUIRED_ENV.payments).every((e) => e.set) && !keyIdInvalid && planSet;
  const paymentsEnv = [...REQUIRED_ENV.payments, ...REQUIRED_ENV.paymentPlans];
  const paymentsStatus: { status: Status; note?: string } = flags.payments()
    ? { status: "ready", note: rzpMode === "test" ? "test mode" : "live payments" }
    : paymentKeysSet
      ? { status: "blocked", note: NEEDS_STEP_ONE }
      : { status: envPresence(paymentsEnv).some((e) => e.set) || keyIdInvalid ? "incomplete" : "missing" };
  // With keys set, ask Razorpay whether the plans charge what the app shows (also catches wrong keys).
  const planProblems = rzp.razorpayKeyId && rzp.razorpayKeySecret && planSet ? await checkPlanPrices() : [];
  const proPrices = proPriceOptions();

  const services: Service[] = [
    {
      id: "auth",
      aliases: ["storage"],
      title: "Sign-in and database",
      unlocks:
        "Turns the app on. People sign in with Google, each gets a private workspace saved in MongoDB, and platform tokens are encrypted before they're stored. Until all of this is set, the whole app is an open demo.",
      cost: "Free: Google sign-in and a MongoDB Atlas M0 cluster",
      env: REQUIRED_ENV.auth,
      optionalEnv: ["MONGODB_DB"],
      status: !live && (weakSecret || encryptionInvalid) ? "incomplete" : stepOne.status,
      statusNote: stepOne.note,
      steps: [
        <>In Google Cloud, create a project, set up the OAuth consent screen, then create an OAuth client ID of type “Web application”.</>,
        <>
          Add these authorised redirect URIs: <Code>{callback("/api/auth/google/callback")}</Code> and{" "}
          <Code>{callback("/api/connect/youtube/callback")}</Code>. Then set <Code>GOOGLE_CLIENT_ID</Code> and{" "}
          <Code>GOOGLE_CLIENT_SECRET</Code>.
        </>,
        <>
          Set <Code>AUTH_SECRET</Code> to a random string of at least {MIN_AUTH_SECRET_LENGTH} characters (
          <Code>openssl rand -base64 32</Code>). It signs the session cookies.
          {weakSecret ? (
            <Problem>
              The current AUTH_SECRET is shorter than {MIN_AUTH_SECRET_LENGTH} characters, so sign-in stays off. Use a longer one.
            </Problem>
          ) : null}
        </>,
        <>
          Set <Code>ADMIN_EMAILS</Code> to your own Google address, e.g. <Code>you@yourdomain.com</Code>. Admins can open this page. Sign-up is
          open: anyone who signs in with Google gets their own private workspace, and signed-out visitors see the interactive demo.
        </>,
        <>
          Create a free M0 cluster in MongoDB Atlas and a database user. Under Network Access allow <Code>0.0.0.0/0</Code> (Vercel
          functions don&apos;t have fixed IPs), then copy the connection string into <Code>MONGODB_URI</Code>.
        </>,
        <>
          Set <Code>TOKEN_ENCRYPTION_KEY</Code> to <Code>openssl rand -base64 32</Code>. Keep it safe: changing it means reconnecting
          every account.
          {encryptionInvalid ? <Problem>The current key isn&apos;t 32 bytes of base64.</Problem> : null}
        </>,
      ],
      note: (
        <>
          <strong className="font-medium text-ink">Already have a MongoDB cluster for another app?</strong> You can reuse it: paste the
          same <Code>MONGODB_URI</Code>. This app keeps everything in its own database, <Code>social_media_handler</Code>, so don&apos;t
          copy the other project&apos;s <Code>MONGODB_DB</Code>. The database user needs read and write access to that database
          (Atlas&apos; default “Read and write to any database” role has it).
        </>
      ),
      links: [
        { label: "Google Cloud credentials", href: "https://console.cloud.google.com/apis/credentials" },
        { label: "MongoDB Atlas", href: "https://cloud.mongodb.com/" },
      ],
    },
    {
      id: "email",
      title: "Email (Resend)",
      unlocks:
        "Sends the account emails: confirm your email, reset your password, you already have an account, your password was changed. Until it's set, email-and-password sign-up and Forgot password are shown switched off; Google sign-in, and email sign-in for accounts that already exist, keep working.",
      cost: "Free tier (check resend.com/pricing for the current numbers)",
      env: REQUIRED_ENV.email,
      optionalEnv: ["SUPPORT_EMAIL"],
      status: emailFromInvalid ? "incomplete" : emailStatus.status,
      statusNote: emailFromInvalid ? undefined : emailStatus.note,
      steps: [
        <>Create a free account at resend.com.</>,
        <>
          Under Domains, add the domain the emails come from: <Code>karthiq.in</Code>, or a subdomain such as{" "}
          <Code>mail.karthiq.in</Code> (that keeps this app&apos;s sending reputation apart from the main domain&apos;s mail).
        </>,
        <>
          In Hostinger, open the domain&apos;s DNS zone (Domains → karthiq.in → DNS / Nameservers) and add every record Resend shows for
          it (the DKIM TXT record, and the MX and SPF TXT records for its sending subdomain) with the same type, name and value. If
          Hostinger&apos;s Name field already ends in the domain, type only the part before it. Leave your existing MX records alone:
          they deliver your own inbox.
        </>,
        <>Back in Resend, press Verify and wait until the domain says “Verified”. It usually takes minutes, sometimes a few hours.</>,
        <>
          Under API Keys, create a key with <strong className="font-medium text-ink">Sending access</strong> (you can limit it to that
          domain) and put it in <Code>RESEND_API_KEY</Code>. Resend shows it only once.
        </>,
        <>
          Set <Code>EMAIL_FROM</Code> to the sender people see, on the verified domain, like{" "}
          <Code>Social Media Handler &lt;noreply@your-domain&gt;</Code>. Replies go to <Code>SUPPORT_EMAIL</Code> when it&apos;s set.
          {emailFromInvalid ? (
            <Problem>EMAIL_FROM isn&apos;t an address or “Name &lt;address&gt;”, so emails stay off.</Problem>
          ) : null}
        </>,
        <>
          Redeploy, then sign up on <Link href="/signup" className="text-accent-text hover:underline">/signup</Link> with an address you
          can read: the confirmation email should arrive within a minute (check spam the first time).
        </>,
      ],
      note: (
        <>
          <strong className="font-medium text-ink">Nothing arrives?</strong> Resend&apos;s Emails and Logs pages show each send and why it
          failed. The usual causes are a domain that isn&apos;t verified yet or an <Code>EMAIL_FROM</Code> on a different domain.
        </>
      ),
      links: [
        { label: "Resend domains", href: "https://resend.com/domains" },
        { label: "Resend API keys", href: "https://resend.com/api-keys" },
        { label: "Resend pricing", href: "https://resend.com/pricing" },
      ],
    },
    {
      id: "media",
      title: "Media uploads (Cloudinary)",
      unlocks: "Stores images and videos for your posts. Instagram and YouTube need media at a public URL to publish.",
      cost: "Free plan",
      env: REQUIRED_ENV.media,
      optionalEnv: ["CLOUDINARY_FOLDER"],
      ...presenceStatus(REQUIRED_ENV.media, flags.media(), live ? undefined : NEEDS_STEP_ONE),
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
      ...presenceStatus(REQUIRED_ENV.scheduler, flags.scheduler(), live ? undefined : NEEDS_STEP_ONE),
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
    {
      id: "payments",
      title: "Payments (Razorpay)",
      unlocks:
        "Lets people buy Pro on the Billing page, monthly or yearly in rupees, through Razorpay Checkout (cards, UPI and net banking). Until it's set, Billing is a Demo with Upgrade switched off.",
      cost: "No setup or monthly fee. Razorpay takes a fee per successful payment: 2% on most Indian cards, UPI and net banking, plus 18% GST on that fee; card subscriptions add 0.9%",
      env: paymentsEnv,
      status: paymentsStatus.status,
      statusNote: paymentsStatus.note,
      steps: [
        <>
          Start in <strong className="font-medium text-ink">Test mode</strong> (the switch in the Razorpay Dashboard). Under Account &amp;
          Settings → Websites &amp; API keys, generate a key and set <Code>RAZORPAY_KEY_ID</Code> (it starts with <Code>rzp_test_</Code>) and{" "}
          <Code>RAZORPAY_KEY_SECRET</Code>. The Billing page shows a “Test mode” badge while these are test keys.
          {keyIdInvalid ? <Problem>RAZORPAY_KEY_ID doesn&apos;t look like a Razorpay key id (rzp_test_… or rzp_live_…).</Problem> : null}
        </>,
        <>
          Under Subscriptions → Plans, create two INR plans: “Pro monthly”, billed every 1 month at{" "}
          <strong className="font-medium text-ink">{proPrices ? formatPrice(proPrices.monthly.amount, "INR") : "the monthly price"}</strong>, and
          “Pro yearly”, billed every 1 year at{" "}
          <strong className="font-medium text-ink">{proPrices ? formatPrice(proPrices.yearly.amount, "INR") : "the yearly price"}</strong> (the
          prices on the pricing page). Put their ids (<Code>plan_…</Code>) in <Code>RAZORPAY_PLAN_PRO_MONTHLY</Code> and{" "}
          <Code>RAZORPAY_PLAN_PRO_YEARLY</Code>. Set only one to offer only that billing period.
          {planProblems.map((problem) => (
            <Problem key={problem}>{problem}</Problem>
          ))}
        </>,
        <>
          Under Account &amp; Settings → Webhooks, add a webhook for <Code>{callback("/api/billing/webhook")}</Code> with a secret you make up (
          <Code>openssl rand -hex 32</Code>), and put the same secret in <Code>RAZORPAY_WEBHOOK_SECRET</Code>. Tick these events:{" "}
          {WEBHOOK_EVENTS.map((event, n) => (
            <span key={event}>
              <Code>{event}</Code>
              {n < WEBHOOK_EVENTS.length - 1 ? " " : ""}
            </span>
          ))}
          .
        </>,
        <>
          Redeploy, then on <Link href="/billing" className="text-accent-text hover:underline">Billing</Link> pay with one of Razorpay&apos;s
          test cards: Pro turns on, and cancelling shows “Pro until …”. Test and live mode each need their own keys, plans and webhook.
        </>,
        <>
          To go live, switch the Dashboard to Live mode (your Razorpay account must be activated and the website verified), create the same
          two plans and the webhook there, and put the live key id, key secret, plan ids and webhook secret in Vercel&apos;s Production
          environment. Subscriptions paid with test keys never count as Pro once live keys are in.
        </>,
      ],
      note: (
        <>
          <strong className="font-medium text-ink">The webhook keeps plans up to date.</strong> Renewals, failed payments and cancellations
          reach the app only through it, so if Razorpay shows it as disabled (after 24 hours of failed deliveries), fix the URL or secret and
          turn it back on.
        </>
      ),
      links: [
        { label: "Razorpay Dashboard", href: "https://dashboard.razorpay.com/" },
        { label: "Subscriptions guide", href: "https://razorpay.com/docs/payments/subscriptions/" },
        { label: "Test cards", href: "https://razorpay.com/docs/payments/payments/test-card-details/" },
        { label: "Razorpay pricing", href: "https://razorpay.com/pricing/" },
      ],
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
          <Code>INSTAGRAM_APP_ID</Code> and <Code>INSTAGRAM_APP_SECRET</Code>. The app can stay in development mode while only
          accounts you add as testers connect.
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
        description="What's configured, what's still demo, and how to switch each part to live. Keys go in your Vercel project's environment variables; this page only shows whether each one is set, never its value. Only admins can open it."
        actions={<Badge tone={readyCount === services.length ? "good" : "neutral"}>{`${readyCount} of ${services.length} ready`}</Badge>}
      />

      <Card className="mb-6 p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-2">App</dt>
            <dd className="mt-0.5 font-semibold">{live ? "Live: open sign-up, a private workspace each" : "Not live: visitors see the interactive demo"}</dd>
          </div>
          <div>
            <dt className="text-ink-2">Public URL</dt>
            <dd className="mt-0.5 font-mono text-[13px] break-all">{base}</dd>
          </div>
          <div>
            <dt className="text-ink-2">Change the public URL</dt>
            <dd className="mt-0.5">
              It&apos;s <Code>https://social.karthiq.in</Code> unless <Code>APP_URL</Code> says otherwise. Redirect
              URIs below follow it.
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
              {s.aliases?.map((alias) => <span key={alias} id={alias} aria-hidden />)}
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
                  <div className="flex min-w-0 flex-col gap-4">
                    <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-ink-2 marker:text-ink-3">
                      {s.steps.map((step, n) => (
                        <li key={n}>{step}</li>
                      ))}
                    </ol>
                    {s.note ? (
                      <p className="flex gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm text-ink-2">
                        <Info className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                        <span>{s.note}</span>
                      </p>
                    ) : null}
                  </div>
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
