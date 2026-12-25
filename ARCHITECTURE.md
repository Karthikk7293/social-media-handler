# Architecture

How Social Media Handler is put together: where code lives, how a request reaches MongoDB and comes back as UI, who
can see what, and how one person's data is kept away from everyone else's. Read this before adding a page, an
action or a collection.

## The short version

- Each person who signs in (Google) gets a **private workspace**: their own connected accounts, posts, analytics and
  inbox state. Every stored document carries a `workspaceId`, and every query filters on it.
- Every page, server action and API route asks one module, `server/auth/viewer.ts`, **who is calling** before it
  touches data. The answer is a signed-in user, a demo viewer, or nobody.
- Only repositories (`server/repositories/*`) talk to MongoDB, and each of their functions needs a `WorkspaceScope`
  that only the viewer module (or a background job reading a stored document) can create.
- Until sign-in, MongoDB and the encryption key are configured, the whole app is an open demo with sample data.
  Once live, signed-out visitors can still click **Try the demo** for read-only sample data.

## Folders and layers

```
app/                       Routes. UI only: no MongoDB, no process.env.
  (marketing)/             Public site: landing, pricing, FAQ, legal. Static.
  (auth)/                  Login and early-access sign-up.
  (app)/                   The product: dashboard, analytics, reports, compose, calendar, posts, inbox,
                           accounts, settings, and the admin-only setup and signups pages.
  actions/                 Server Actions: the app's own mutation API (forms and buttons call these).
                           workspace.ts renames and deletes a workspace.
  api/                     HTTP endpoints for outsiders: OAuth callbacks, QStash webhook, Vercel cron,
                           CSV export, upload signing.
  demo/                    "Try the demo" entry.
components/                React components. Client components get plain data (DTOs) as props.
lib/                       Shared and browser-safe: types, formatting, validation, pricing, FAQ, and the
                           security headers (security-headers.ts, used by next.config.ts).
server/                    Server-only. Nothing here can be imported by a client component.
  env.ts                   Every environment variable, read in one place. Feature flags.
  auth/                    Sessions, Google sign-in, OAuth state, and the access rules (viewer.ts, access.ts).
  db/                      MongoDB client (client.ts) and workspace scope (scope.ts).
  repositories/            One file per collection. The only code that queries MongoDB.
  services/                The data access layer pages and actions call: auth check, demo or real, DTOs.
                           One per area: analytics, posts, publishing, inbox, media, workspace, waitlist.
  platforms/               Instagram, Facebook, YouTube and X adapters behind one interface.
  demo/                    Sample data for the demo.
  security/                Token encryption (AES-256-GCM).
proxy.ts                   Optimistic redirect to /login before app pages render (cookies only).
```

The rule of thumb: **`app/` and `components/` decide what things look like; `server/services/` decides what data
the viewer may see; `server/repositories/` is the only code that knows MongoDB exists.**

## How a request flows

Reading (a page):

```
Browser ──▶ proxy.ts ─────────────▶ app/(app)/posts/page.tsx ──▶ server/services/posts.ts ──▶ server/repositories/posts.ts ──▶ MongoDB
            cookie present?           requireViewer()               requireViewer() again          find({ workspaceId, … })
            else → /login             renders DTOs                  demo? → sample data            docs → Post DTOs
                                                                     user? → scope → repository
```

Writing (a button or form):

```
Client component ──▶ app/actions/posts.ts ("use server") ──▶ service / repository ──▶ MongoDB
                      1. zod-validate the input
                      2. authorize("workspace:write")  → user + scope, or demo: true, or 401
                      3. demo → simulated success, nothing saved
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
```

Jobs read the document first and act inside `trustedScope(doc.workspaceId)`. They never take a workspace from the
request.

## Who is calling

`server/auth/viewer.ts` answers once per request (cached) from the session cookie, the user record in MongoDB and
the environment. The rules themselves are pure functions in `server/auth/access.ts`, covered by
`tests/access.test.ts`.

| Viewer | When | Sees |
| --- | --- | --- |
| Demo, reason `setup` | The app isn't configured yet | Sample data everywhere, Setup guide |
| Demo, reason `visitor` | Live app, signed out, clicked Try the demo | Sample data; nothing is saved |
| User, role `member` | Signed in, email in `ALLOWED_EMAILS` | Their own workspace |
| User, role `admin` | Signed in, email in `ADMIN_EMAILS` | Their own workspace, plus Setup and Sign-ups |
| Nobody | Live app, signed out, no demo cookie | Redirected to /login (pages) or 401 (actions, API) |

A session only counts while the user record still exists, is active, matches the session's version ("sign out of
every device" bumps it) and the email is still on the access lists. Removing someone from `ALLOWED_EMAILS` locks them
out on their next request.

| Page | Nobody | Demo visitor | Member | Admin |
| --- | --- | --- | --- | --- |
| Public site, /login, /signup, /demo | ✓ | ✓ | ✓ | ✓ |
| Dashboard, analytics, reports, compose, calendar, posts, inbox, accounts | → /login | sample data | own data | own data |
| /settings (workspace & privacy) | → /login | → /login | ✓ | ✓ |
| /setup (keys checklist, names only) | → /login | 404 | 404 | ✓ |
| /signups (early-access list) | → /login | 404 | 404 | ✓ |

Before the app is configured, everyone is a `setup` demo viewer and /setup is open: it's how the owner configures
it, and it only ever shows variable names and whether each is set.

Checks happen in three places, on purpose:

1. `proxy.ts`: optimistic. Reads cookies only, so it saves a render but can't see the database.
2. Pages call `requireViewer()` / `requirePermission()`.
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
| `audit_log` | Sign-ins, connects, publishes, deletions (ids only); expires after 180 days | `workspaceId` |
| `waitlist`, `waitlist_attempts` | Early-access sign-ups; rate-limit records (hashed IPs, expire) | Admin-only |

Indexes are declared next to each collection (`defineCollection`) and created on first use.

## Security measures

- Google sign-in with PKCE and a signed, 10-minute state cookie. The ID token is verified against Google's keys,
  the email must be verified and on the access lists.
- Session: signed JWT (HS256, `AUTH_SECRET` of at least 32 characters) in an httpOnly, SameSite=Lax cookie.
  In production every cookie uses the `__Host-` prefix, so other sites on the same parent domain can't set or
  overwrite it.
- Connect flows are bound to the user who started them: the callback rejects a different signed-in user.
- Platform tokens are encrypted at rest and only decrypted inside `getStoredAccount`. They never reach the browser.
- Every server action and API route is treated as a public endpoint: input validated with zod, `authorize()` first.
- Machine endpoints check secrets: `CRON_SECRET` (constant-time) for the cron, QStash signatures for publishing.
- Response headers: Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy,
  `Permissions-Policy`, and HSTS in production.
- Errors shown to people never include tokens or raw platform responses.
- `server-only` on every server module that touches secrets, MongoDB or platforms: importing one from a client
  component fails the build. The few pure modules without it (token signing, access rules, scope, encryption
  helpers, demo data) stay pure so `proxy.ts` and the tests can load them; no client component imports `server/`.

## Privacy

- People only ever see their own workspace. Admins see the Setup checklist and the early-access list; there is no
  admin view of other workspaces.
- **Settings → Delete my account and data** removes the user, the workspace, connected accounts and tokens, posts
  (cancelling scheduled ones), stored analytics, inbox marks, the workspace's uploads and their early-access
  sign-up, then signs them out. The audit log keeps id-only records until they expire.
- The audit log never stores tokens, post text, or emails of people who aren't users.

## Adding something

A new page that shows workspace data:

1. Put the read in a service: `requireViewer()`, demo data for demo viewers, the repository with `scopeOf(viewer)`
   for users, return a DTO.
2. The page calls `requireViewer()` and the service, and renders.
3. If only admins may see it, add a permission in `server/auth/access.ts` (with a test) and use
   `requirePermission()`.

A new mutation:

1. A server action: zod schema, `authorize("workspace:write")`, demo → simulated success, scoped repository call,
   `recordAudit()` if it matters for security, `revalidatePath()`, return an `ActionResult`.

A new collection:

1. A file in `server/repositories/` with `defineCollection(name, indexes)`, a `workspaceId` field, and functions
   that take a `WorkspaceScope` first.
2. Add it to workspace deletion (`app/actions/workspace.ts`).
