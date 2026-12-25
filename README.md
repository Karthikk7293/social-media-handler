# Social Media Handler

Plan, publish and measure Instagram, Facebook, YouTube and X from one place.

- **Analytics**: followers, views, engagement and top posts per platform and combined, compared with the previous period.
- **Compose & schedule**: write once, tailor per platform, preview, upload media, schedule on a content calendar.
- **Unified inbox**: comments, messages and mentions from every platform in one list, with replies.
- **Reports**: any date range as a table, a CSV download, or a printable PDF.
- **Multiple accounts**: connect several accounts per platform (e.g. two Instagram accounts, every Facebook Page
  you manage), filter analytics and the inbox by account, and post to any mix of them.

## Demo until you connect

Every screen works with no keys at all. A section whose service or account isn't set up shows sample data and a
**Demo** badge saying what to add. Nothing is saved or posted in demo mode. As each key is added and each account is
connected, that part switches to real data. The in-app **Setup** page (`/settings`) shows what's set, what each piece
unlocks, and the exact redirect URIs to register.

| Piece | Unlocks | Cost |
| --- | --- | --- |
| Google sign-in | Locks the app to your email. Required before anything is live. | Free |
| MongoDB Atlas + token encryption key | Saving posts, analytics history and connected accounts | Free (M0) |
| Cloudinary | Media uploads | Free plan |
| Upstash QStash | Publishing at the exact scheduled minute (otherwise once a day) | Free plan |
| Vercel cron + `CRON_SECRET` | Daily analytics sync, token refresh, due-post fallback | Free (Hobby: daily) |
| Instagram, Facebook | Analytics, inbox, publishing for your own accounts (no Meta app review needed) | Free |
| YouTube | Channel analytics, comment replies, uploads | Free (API quota) |
| X | Publishing (about a cent per post). Live X analytics/mentions only with `X_ENABLE_READS=true` | Paid per request |

All variables are listed in [`.env.example`](.env.example).

## Run it

```sh
npm install
npm run dev        # http://localhost:3000
npm run typecheck
npm run lint
npm test
```

Node 20.9+ (Next.js 16). Deploys to Vercel as is; `vercel.json` registers the daily cron.

## How it's built

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Recharts.
- `server/services/workspace-mode.ts` decides per request what is live and what is demo; pages, services and Demo badges all read it.
- `lib/platforms/*` holds one adapter per platform behind a single interface (OAuth, analytics, inbox, replies,
  publishing). `withAccount()` refreshes tokens before each call.
- Platform tokens are encrypted with AES-256-GCM before they reach MongoDB. Sessions are signed, httpOnly cookies.
  Every server action and API route checks the session itself, and nothing is readable or writable until sign-in
  is configured.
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
- `APP_URL` must be the stable public URL: OAuth redirect URIs and QStash signatures are checked against it.
