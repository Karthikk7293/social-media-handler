# Architecture

How Social Media Handler is put together: where code lives, how a request reaches MongoDB and comes back as UI, who
can see what, and how one person's data is kept away from everyone else's. Read this before adding a page, an
action or a collection.

## The short version

- Sign-up is open: anyone with a Google account can sign in, and their first sign-in creates their user and a
  **private workspace**: their own connected accounts, posts, analytics and inbox state. Every stored document
  carries a `workspaceId`, and every query filters on it.
- Every page, server action and API route asks one module, `server/auth/viewer.ts`, **who is calling** before it
  touches data. The answer is a signed-in user, the `setup` viewer (the app isn't configured yet), or nobody.
- Only repositories (`server/repositories/*`) talk to MongoDB, and each of their functions needs a `WorkspaceScope`
  that only the viewer module (or a background job reading a stored document) can create.
- Signed-out visitors get the **interactive demo** at `/demo`: a clickable walkthrough with a demo shop's sample data,
  where nothing is saved or posted. Opening a workspace page while signed out lands there (Settings and Setup go to
  /login), and signing in returns to the page.
- Until sign-in, MongoDB and the encryption key are configured, nobody can sign in: everyone gets the interactive
  demo, and only `/setup` (the configuration checklist) stays open.

## Folders and layers

```
app/                       Routes. UI only: no MongoDB, no process.env.
  (marketing)/             Public site: landing, pricing, FAQ, about, contact, legal (terms, privacy,
                           refunds, data deletion). Static.
    demo/                  The interactive demo (/demo) for signed-out visitors: sample data, nothing saved.
                           Its pieces live in components/demo/.
  (auth)/                  Sign-in and sign-up, both with Google.
  (app)/                   The product: dashboard, analytics, reports, compose, calendar, posts, inbox,
                           accounts, billing, settings, and the admin-only setup page. Signed-in users only (Setup is
                           also open before the app is configured).
  actions/                 Server Actions: the app's own mutation API (forms and buttons call these).
                           workspace.ts renames and deletes a workspace.
  api/                     HTTP endpoints for outsiders: OAuth callbacks, QStash webhook, Vercel cron,
                           Razorpay webhook (billing/webhook), CSV export, upload signing.
components/                React components. Client components get plain data (DTOs) as props.
lib/                       Shared and browser-safe: types, formatting, validation, pricing, FAQ, and the
                           security headers (security-headers.ts, used by next.config.ts).
server/                    Server-only. Nothing here can be imported by a client component.
  env.ts                   Every environment variable, read in one place. Feature flags.
  auth/                    Sessions, Google sign-in, OAuth state, and the access rules (viewer.ts, access.ts).
  db/                      MongoDB client (client.ts) and workspace scope (scope.ts).
  repositories/            One file per collection. The only code that queries MongoDB.
  services/                The data access layer pages and actions call: auth check, demo or real, DTOs.
                           One per area: analytics, posts, publishing, inbox, media, workspace.
  platforms/               Instagram, Facebook, YouTube and X adapters behind one interface.
  demo/                    Sample data (the demo shop), for platforms that aren't connected yet.
  security/                Token encryption (AES-256-GCM).
  billing/                 Razorpay: REST calls (razorpay.ts, server-only) and pure rules: signatures, config and
                           plan choice, event → state, webhook steps.
proxy.ts                   Optimistic redirect before app pages render (cookies only): to /demo, or to /login
                           for Settings and Setup.
```

The rule of thumb: **`app/` and `components/` decide what things look like; `server/services/` decides what data
the viewer may see; `server/repositories/` is the only code that knows MongoDB exists.**

## How a request flows

Reading (a page):

```
Browser ──▶ proxy.ts ─────────────▶ app/(app)/posts/page.tsx ──▶ server/services/posts.ts ──▶ server/repositories/posts.ts ──▶ MongoDB
            session cookie?           requireUser()                 requireUser() again            find({ workspaceId, … })
            else → /demo?next=…       renders DTOs                  scope → repository             docs → Post DTOs
                                                                     not connected? → sample data
```

Writing (a button or form):

```
Client component ──▶ app/actions/posts.ts ("use server") ──▶ service / repository ──▶ MongoDB
                      1. zod-validate the input
                      2. authorize("workspace:write")  → user + scope, or 401
                      3. a sample (demo) item → demo: true, nothing saved or sent
                      4. scoped call, recordAudit(), revalidatePath()
                      5. return ActionResult (never a document, never a token)
```

Talking to a platform:

```
service ──▶ withAccount(scope, accountId, fn)  (server/platforms/run.ts)
              loads the account inside the scope, decrypts its token, refreshes it if needed,
              marks the account "reconnect" if the platform rejects it ──▶ adapter (instagram.ts, …)
```

Background work (no user present):

```
Vercel cron (daily, CRON_SECRET) ──▶ app/api/cron/daily ──▶ publishDuePosts() + syncAllAccounts()
QStash (signed message)          ──▶ app/api/publish     ──▶ publishPost(postId)
Razorpay (signed webhook)        ──▶ app/api/billing/webhook ──▶ processRazorpayWebhook(): raw-body signature,
                                     once per event id, workspace from the stored subscription id
```

Jobs read the document first and act inside `trustedScope(doc.workspaceId)`. They never take a workspace from the
request.

## Who is calling

`server/auth/viewer.ts` answers once per request (cached) from the session cookie, the user record in MongoDB and
the environment. The rules themselves are pure functions in `server/auth/access.ts`, covered by
`tests/access.test.ts`.

| Viewer | When | Sees |
| --- | --- | --- |
| `setup` | The app isn't configured yet (sign-in, MongoDB or the encryption key is missing) | Only /setup; every other app page shows the interactive demo |
| User, role `member` | Signed in with Google (sign-up is open to anyone) | Their own workspace |
| User, role `admin` | Signed in, email in `ADMIN_EMAILS` | Their own workspace, plus Setup |
| Nobody | Live app, signed out | The interactive demo or /login (pages), 401 (actions, API) |

A session only counts while the user record still exists, is active, and matches the session's version ("sign out
of every device" bumps it) and email. Turning a user off locks them out on their next request.

| Page | `setup` | Nobody | Member | Admin |
| --- | --- | --- | --- | --- |
| Public site, /demo, /login, /signup | ✓ | ✓ | ✓ | ✓ |
| Dashboard, analytics, reports, compose, calendar, posts, inbox, accounts | → /demo | → /demo | own data | own data |
| /settings (workspace & privacy) | → /demo | → /login | ✓ | ✓ |
| /billing (plan and payments) | → /demo | → /login | own workspace | own workspace |
| /setup (keys checklist, names only) | ✓ | → /login | 404 | ✓ |

Redirects carry the page that was asked for as `?next=`, so signing in brings the visitor back to it. Inside a
workspace, platforms that aren't connected or configured yet show sample data marked Demo.

Before the app is configured, everyone is the `setup` viewer. Nobody can sign in, so the app pages show the
interactive demo and only /setup is open: it's how the owner configures the app, and it only ever shows variable
names and whether each is set.

Checks happen in three places, on purpose:

1. `proxy.ts`: optimistic. Reads cookies only, so it saves a render but can't see the database.
2. Pages call `requireUser()` / `requirePermission()`.
3. Services and actions check again. This is the check that matters: layouts don't re-run on every navigation, and
   a page that forgets its check still can't get data from a service.

## Keeping workspaces apart

- `WorkspaceScope` (`server/db/scope.ts`) is a branded type. Repositories take it as their first argument and put
  `workspaceId: scope.workspaceId` in every filter and every insert.
- It's created in two places only: `scopeOf(viewer)` for a signed-in user, and `trustedScope(doc.workspaceId)` in
  background jobs. Never from a query string, form field or request body.
- Ids that are unique per workspace are stored as `${workspaceId}|${key}` (`scopedId`), so a guessed id from
  another workspace matches nothing. Two workspaces may connect the same Instagram account; each keeps its own copy
  and tokens.
- In-memory caches are keyed by workspace too.
- Uploads go to a per-workspace Cloudinary folder, and posts may only reference media in their own folder.

## Data in MongoDB

Database: `MONGODB_DB` (default `social_media_handler`). It can share a cluster with other apps; it never shares a
database.

| Collection | Holds | Scoped by |
| --- | --- | --- |
| `users` | Email, name, picture, workspace id, status, session version | Unique email |
| `workspaces` | Name, owner, plan | `_id` |
| `accounts` | Connected social accounts; tokens encrypted with AES-256-GCM | `workspaceId` |
| `posts` | Drafts, scheduled and published posts, per-account results | `workspaceId` |
| `metrics_daily` | Daily numbers per account | `workspaceId` |
| `inbox_state` | Read and replied marks for inbox items | `workspaceId` |
| `billing` | Each workspace's Pro subscription: Razorpay subscription and plan ids, billing period, status, period end, cancel at period end, test/live mode. No card, UPI or bank details | `_id` = workspaceId; unique subscriptionId |
| `billing_events` | Razorpay webhook event ids already handled; expire after 30 days | Event id; no workspace data |
| `audit_log` | Sign-ins, connects, publishes, deletions (ids only); expires after 180 days | `workspaceId` |

Indexes are declared next to each collection (`defineCollection`) and created on first use.

## Security measures

- Google sign-in with PKCE and a signed, 10-minute state cookie. The ID token is verified against Google's keys,
  and the email must be verified. Sign-up is open, so there's no access list: `ADMIN_EMAILS` only decides who is an
  admin.
- Cookies: only the session cookie and that short-lived state cookie.
- Session: signed JWT (HS256, `AUTH_SECRET` of at least 32 characters) in an httpOnly, SameSite=Lax cookie.
  In production every cookie uses the `__Host-` prefix, so other sites on the same parent domain can't set or
  overwrite it.
- Connect flows are bound to the user who started them: the callback rejects a different signed-in user.
- Platform tokens are encrypted at rest and only decrypted inside `getStoredAccount`. They never reach the browser.
- Every server action and API route is treated as a public endpoint: input validated with zod, `authorize()` first.
- Machine endpoints check secrets: `CRON_SECRET` (constant-time) for the cron, QStash signatures for publishing.
- Response headers: Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy,
  `Permissions-Policy`, and HSTS in production.
- Payments: Razorpay Checkout collects payment details. The server picks the plan (so the amount), verifies
  Checkout's signature (HMAC-SHA256 of payment_id|subscription_id with the key secret) against the subscription on
  record, and every webhook's `X-Razorpay-Signature` over the raw body, both in constant time. Webhook events are
  handled once per event id, and older events never overwrite newer state. The CSP allows checkout, cdn, api and
  lumberjack.razorpay.com; COOP is `same-origin-allow-popups` so Checkout's bank and 3-D Secure pop-ups work.
- Errors shown to people never include tokens or raw platform responses.
- `server-only` on every server module that touches secrets, MongoDB or platforms: importing one from a client
  component fails the build. The few pure modules without it (token signing, access rules, scope, encryption
  helpers, demo data) stay pure so `proxy.ts` and the tests can load them; no client component imports `server/`.

## Privacy

- People only ever see their own workspace. Admins also see the Setup checklist; there is no admin view of other
  workspaces.
- **Settings → Delete my account and data** removes the user, the workspace, connected accounts and tokens, posts
  (cancelling scheduled ones), stored analytics, inbox marks and the workspace's uploads, then signs them out. It
  first cancels any Pro subscription straight away (best effort; a failure is logged with the subscription id). The
  audit log keeps id-only records until they expire.
- The audit log never stores tokens, post text, or emails of people who aren't users.

## Adding something

A new page that shows workspace data:

1. Put the read in a service: `requireUser()`, the repository with `scopeOf(viewer)`, sample data for platforms
   that aren't connected yet, return a DTO.
2. The page calls `requireUser()` and the service, and renders. Add its path to the matcher in `proxy.ts`, so a
   signed-out visitor lands on the interactive demo before it renders.
3. If only admins may see it, add a permission in `server/auth/access.ts` (with a test) and use
   `requirePermission()`.

A new mutation:

1. A server action: zod schema, `authorize("workspace:write")`, scoped repository call, `recordAudit()` if it
   matters for security, `revalidatePath()`, return an `ActionResult`. Sample (demo) items answer `demo: true` and
   change nothing.

A new collection:

1. A file in `server/repositories/` with `defineCollection(name, indexes)`, a `workspaceId` field, and functions
   that take a `WorkspaceScope` first.
2. Add it to workspace deletion (`app/actions/workspace.ts`).
