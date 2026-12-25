# Social Media Handler

Plan, publish and measure Instagram, Facebook, YouTube and X from one place.

- **Analytics**: followers, views, engagement and top posts per platform and combined, compared with the previous period.
- **Compose & schedule**: write once, tailor per platform, preview, upload media, schedule on a content calendar.
- **Unified inbox**: comments, messages and mentions from every platform in one list, with replies.
- **Reports**: any date range as a table, a CSV download, or a printable PDF.
- **Multiple accounts**: connect several accounts per platform (e.g. two Instagram accounts, every Facebook Page
  you manage), filter analytics and the inbox by account, and post to any mix of them.

## Demo until you set it up

Every screen works with no keys at all: until sign-in and the database are configured, the whole app is an open demo
with sample data, and nothing is saved or posted. Once it's live, people sign in with Google and each gets a private
workspace; a signed-out visitor can still click **Try the demo** (`/demo`) for read-only sample data. Inside a
workspace, a section whose service or account isn't set up yet shows sample data and a **Demo** badge saying what to
add. The in-app **Setup** page (`/setup`, admins only once live) shows which keys are set (names only, never values),
what each piece unlocks, and the exact redirect URIs to register.

| Piece | Unlocks | Cost |
| --- | --- | --- |
| Google sign-in + MongoDB Atlas + token encryption key | Turns the app on: invite-only sign-in, a private workspace per person, saved posts, analytics and accounts | Free (M0) |
| Cloudinary | Media uploads | Free plan |
| Upstash QStash | Publishing at the exact scheduled minute (otherwise once a day) | Free plan |
| Vercel cron + `CRON_SECRET` | Daily analytics sync, token refresh, due-post fallback | Free (Hobby: daily) |
| Instagram, Facebook | Analytics, inbox, publishing for your own accounts (no Meta app review needed) | Free |
| YouTube | Channel analytics, comment replies, uploads | Free (API quota) |
| X | Publishing (about a cent per post). Live X analytics/mentions only with `X_ENABLE_READS=true` | Paid per request |

All variables are listed in [`.env.example`](.env.example).

## Set it up

In this order (the Setup page walks through the same steps with your real redirect URIs):

1. **Google sign-in.** Create an OAuth client ("Web application") in Google Cloud and register
   `https://social.karthiq.in/api/auth/google/callback` and `https://social.karthiq.in/api/connect/youtube/callback`. Set `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, and `AUTH_SECRET` (at least 32 characters: `openssl rand -base64 32`).
2. **Who can sign in.** Set `ADMIN_EMAILS` to your own address (e.g. `you@yourdomain.com`). Admins can also open Setup
   and the sign-up list. To invite other people, add them to `ALLOWED_EMAILS` (optional, comma-separated).
3. **Database.** Set `MONGODB_URI` to a MongoDB Atlas connection string. You can reuse a cluster another app already
   uses: this app keeps everything in its own database (`MONGODB_DB`, default `social_media_handler`), so don't copy
   the other project's `MONGODB_DB`. The database user needs read and write access to that database (Atlas' default
   "Read and write to any database" role has it). Allow `0.0.0.0/0` under Network Access (Vercel has no fixed IPs).
4. **Token encryption.** Set `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`). Keep it: changing it means
   reconnecting every account.
5. Deploy. The app is now live. Then add whichever of Cloudinary, QStash, `CRON_SECRET` and the platform app keys you
   need, and connect accounts on the Accounts page.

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
- **Invite-only sign-in.** Google sign-in, limited to `ADMIN_EMAILS` and `ALLOWED_EMAILS`. Removing an address locks
  that person out on their next request. Sessions are signed, httpOnly cookies, and "Sign out of every device" in
  Settings revokes them all.
- **Admins** (`ADMIN_EMAILS`) also see Setup and the early-access sign-up list. Nobody, admins included, can open
  another person's workspace in the app. Other people get a 404 for admin pages.
- **Try the demo.** Signed-out visitors can look around read-only sample data. Nothing they do is saved, and the demo
  never touches a real workspace.
- **Encrypted tokens.** Platform tokens are encrypted with AES-256-GCM before they reach MongoDB, and never sent to
  the browser.
- **Audit log.** Sign-ins, sign-outs, account connections, publishing, deletions and workspace changes are logged with
  ids only (no tokens, no post text) and deleted automatically after 180 days.
- **Delete my data.** Settings → "Delete my account and data" deletes the account and everything in the workspace
  (accounts, tokens, posts, uploaded media, analytics, inbox markers, the early-access sign-up) and signs out.
- **Headers.** Every response sends a Content Security Policy, HSTS (production), `X-Frame-Options: DENY`,
  `nosniff`, a strict referrer policy and a Permissions-Policy (`lib/security-headers.ts`, wired in `next.config.ts`).

## How it's built

[`ARCHITECTURE.md`](ARCHITECTURE.md) has the details. In short:

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Recharts, MongoDB.
- `server/auth/viewer.ts` answers "who is calling" for every page, action and route; `server/services/*` return
  sample data for demo viewers and the viewer's own workspace for signed-in users; `server/repositories/*` are the only
  code that queries MongoDB, always within one workspace.
- `server/platforms/*` holds one adapter per platform behind a single interface (OAuth, analytics, inbox, replies,
  publishing). `withAccount()` refreshes tokens before each call.
- Scheduled posts are claimed atomically before publishing, so a retried QStash delivery or the daily job can't post twice.

## Known limits

- **YouTube** makes every upload private until the Google Cloud project passes YouTube's free API audit. If the
  OAuth consent screen stays in "Testing", Google expires refresh tokens after 7 days.
- **Instagram** publishes JPEG images only; uploads are converted through Cloudinary (`f_jpg`). Text-only posts
  aren't possible there.
- **Meta insights**: Meta has been retiring Page and Instagram metrics. Each metric is fetched on its own and skipped
  if Meta refuses it, so a retired metric leaves a gap instead of breaking the sync.
- **QStash's free plan** delays a message by at most 7 days. Posts scheduled further out are relayed: the endpoint
  re-queues itself until the post is due.
- **X** has no free API tier. Posting costs about a cent per post; reads stay off unless `X_ENABLE_READS=true`.
- The public URL is `https://social.karthiq.in` (set in `lib/domain.ts`; `APP_URL` overrides it). OAuth redirect URIs
  and QStash signatures are checked against it, and production pages on any `*.vercel.app` address redirect there
  (308) so search engines index one address. `/api/` is never redirected.
