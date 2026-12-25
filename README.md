# Social Media Handler

Plan, publish and measure Instagram, Facebook, YouTube and X from one place.

- **Analytics**: followers, views, engagement and top posts per platform and combined, compared with the previous period.
- **Compose & schedule**: write once, tailor per platform, preview, upload media, schedule on a content calendar.
- **Unified inbox**: comments, messages and mentions from every platform in one list, with replies.
- **Reports**: any date range as a table, a CSV download, or a printable PDF.
- **Multiple accounts**: connect several accounts per platform (e.g. two Instagram accounts, every Facebook Page
  you manage), filter analytics and the inbox by account, and post to any mix of them.

## Try it, then sign up

Signed-out visitors get an **interactive demo** at `/demo`: an animated, clickable walkthrough with sample data from a
demo shop (Lumen & Leaf). Drag posts around the content calendar, publish one post to several accounts, watch a
message arrive in the unified inbox and read an analytics chart. Nothing is saved or posted.

Anyone can sign up with Google, and their first sign-in creates their own private workspace. The app pages
(dashboard, analytics, reports, compose, calendar, posts, inbox, accounts, settings) need sign-in: a signed-out visitor
who opens one lands on `/demo` (Settings goes to the sign-in page instead) and comes back to that page after signing
in. Inside a workspace, a section whose service or account isn't set up yet shows sample data and a **Demo** badge
saying what to add.

Until sign-in, MongoDB and the encryption key are configured, nobody can sign in: everyone gets the interactive demo,
and only the **Setup** page (`/setup`) stays open. It shows which keys are set (names only, never values), what each
piece unlocks, and the exact redirect URIs to register. Once the app is live, only admins can open it.

| Piece | Unlocks | Cost |
| --- | --- | --- |
| Google sign-in + MongoDB Atlas + token encryption key | Turns the app on: open sign-up with Google, a private workspace per person, saved posts, analytics and accounts | Free (M0) |
| Cloudinary | Media uploads | Free plan |
| Upstash QStash | Publishing at the exact scheduled minute (otherwise once a day) | Free plan |
| Vercel cron + `CRON_SECRET` | Daily analytics sync, token refresh, due-post fallback | Free (Hobby: daily) |
| Instagram, Facebook | Analytics, inbox, publishing. Your own accounts need no Meta app review; other people's do | Free |
| YouTube | Channel analytics, comment replies, uploads | Free (API quota) |
| X | Publishing (about a cent per post). Live X analytics/mentions only with `X_ENABLE_READS=true` | Paid per request |
| Razorpay (`RAZORPAY_*`) | Pro billing in INR: monthly or yearly subscriptions, cancel at period end, webhook-driven state. Without the keys, `/billing` is a Demo with Upgrade switched off | No monthly fee; a fee per successful payment |

All variables are listed in [`.env.example`](.env.example).

## Set it up

In this order (the Setup page walks through the same steps with your real redirect URIs):

1. **Google sign-in.** Create an OAuth client ("Web application") in Google Cloud and register
   `https://social.karthiq.in/api/auth/google/callback` and `https://social.karthiq.in/api/connect/youtube/callback`. Set `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, and `AUTH_SECRET` (at least 32 characters: `openssl rand -base64 32`).
2. **Admins.** Set `ADMIN_EMAILS` to your own address (e.g. `you@yourdomain.com`; comma-separated for more than one).
   Admins get a workspace like everyone else and can also open Setup. It doesn't limit who can sign in: sign-up is
   open to anyone with a Google account.
3. **Database.** Set `MONGODB_URI` to a MongoDB Atlas connection string. You can reuse a cluster another app already
   uses: this app keeps everything in its own database (`MONGODB_DB`, default `social_media_handler`), so don't copy
   the other project's `MONGODB_DB`. The database user needs read and write access to that database (Atlas' default
   "Read and write to any database" role has it). Allow `0.0.0.0/0` under Network Access (Vercel has no fixed IPs).
4. **Token encryption.** Set `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`). Keep it: changing it means
   reconnecting every account.
5. Deploy. The app is now live. Then add whichever of Cloudinary, QStash, `CRON_SECRET` and the platform app keys you
   need, and connect accounts on the Accounts page.
6. **Payments (optional).** In Razorpay (test mode first) create the two INR plans (Pro monthly ₹1,299, Pro yearly
   ₹11,988), a webhook to `https://social.karthiq.in/api/billing/webhook`, and set `RAZORPAY_KEY_ID`,
   `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_PRO_MONTHLY` and `RAZORPAY_PLAN_PRO_YEARLY`. The
   Setup page (`/setup#payments`) lists the events to tick and checks each plan's price. See
   [docs/RELEASE.md](docs/RELEASE.md) before switching to live keys.

## Run it

```sh
npm install
npm run dev        # http://localhost:3000
npm run typecheck
npm run lint
npm test
```

Node 20.9+ (Next.js 16). Deploys to Vercel as is; `vercel.json` registers the daily cron.

## Security and privacy

- **Private workspaces.** Everyone who signs in gets their own workspace. Every stored document carries a
  `workspaceId`, every query filters on it, and only the signed-in person's own workspace can be reached from a request.
- **Open sign-up.** Anyone can sign in with Google; the first sign-in creates their user and their own workspace. A
  session only counts while that user still exists and is active. Sessions are signed, httpOnly cookies, and "Sign
  out of every device" in Settings revokes them all.
- **Admins** (`ADMIN_EMAILS`) also see Setup (which keys are set, names only). Nobody, admins included, can open
  another person's workspace in the app. Other people get a 404 for admin pages.
- **Interactive demo.** Signed-out visitors get a walkthrough with sample data at `/demo`. Nothing they do is saved
  or posted, and the demo never touches a real workspace.
- **Encrypted tokens.** Platform tokens are encrypted with AES-256-GCM before they reach MongoDB, and never sent to
  the browser.
- **Audit log.** Sign-ins, sign-outs, account connections, publishing, deletions and workspace changes are logged with
  ids only (no tokens, no post text) and deleted automatically after 180 days.
- **Delete my data.** Settings → "Delete my account and data" deletes the account and everything in the workspace
  (accounts, tokens, posts, uploaded media, analytics, inbox markers) and signs out. It also cancels a Pro
  subscription immediately; billing records that tax law requires are kept.
- **Headers.** Every response sends a Content Security Policy, HSTS (production), `X-Frame-Options: DENY`,
  `nosniff`, a strict referrer policy and a Permissions-Policy (`lib/security-headers.ts`, wired in `next.config.ts`).

## Public pages and payments

The public site has the pages Razorpay's website check asks for: About (`/about`), Contact (`/contact`), Pricing
(`/pricing`), Terms (`/terms`), Privacy (`/privacy`) and Cancellation & refunds (`/refunds`, which also covers
delivery). Before submitting the site to Razorpay, set `SUPPORT_EMAIL`, `LEGAL_NAME` (the business name on your
Razorpay account) and `LEGAL_JURISDICTION`; `LEGAL_ADDRESS` and `SUPPORT_PHONE` are optional and show on /contact when
set. Pro is billed in rupees; dollar prices are for reference. The refund window, refund and reply times and the
price-change notice live in `lib/billing-policy.ts`.

## Checks before deploying

Every push runs GitHub's **Checks** workflow (secrets scan, typecheck, lint, unit tests, payments and security,
dependency audit, production build). Vercel builds production from `main`, so require **All checks passed** on
`main` in the repository settings. The full pre-deploy and go-live checklist is in [docs/RELEASE.md](docs/RELEASE.md).

## How it's built

[`ARCHITECTURE.md`](ARCHITECTURE.md) has the details. In short:

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Recharts, MongoDB.
- `server/auth/viewer.ts` answers "who is calling" for every page, action and route; `server/services/*` return the
  signed-in user's own workspace, with sample data for platforms that aren't connected or configured yet;
  `server/repositories/*` are the only code that queries MongoDB, always within one workspace.
- `server/platforms/*` holds one adapter per platform behind a single interface (OAuth, analytics, inbox, replies,
  publishing). `withAccount()` refreshes tokens before each call.
- Scheduled posts are claimed atomically before publishing, so a retried QStash delivery or the daily job can't post twice.

## Known limits

- **YouTube** makes every upload private until the Google Cloud project passes YouTube's free API audit. If the
  OAuth consent screen stays in "Testing", Google expires refresh tokens after 7 days.
- **Instagram** publishes JPEG images only; uploads are converted through Cloudinary (`f_jpg`). Text-only posts
  aren't possible there.
- **Instagram and Facebook for other people**: in Meta's development mode only accounts with a role on your Meta app
  (yours) can connect. Everyone else who signs up needs Meta's app review to be done first; until then those
  platforms show them sample data.
- **Meta insights**: Meta has been retiring Page and Instagram metrics. Each metric is fetched on its own and skipped
  if Meta refuses it, so a retired metric leaves a gap instead of breaking the sync.
- **QStash's free plan** delays a message by at most 7 days. Posts scheduled further out are relayed: the endpoint
  re-queues itself until the post is due.
- **X** has no free API tier. Posting costs about a cent per post; reads stay off unless `X_ENABLE_READS=true`.
- The public URL is `https://social.karthiq.in` (set in `lib/domain.ts`; `APP_URL` overrides it). OAuth redirect URIs
  and QStash signatures are checked against it, and production pages on any `*.vercel.app` address redirect there
  (308) so search engines index one address. `/api/` is never redirected.
