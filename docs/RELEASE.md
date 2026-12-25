# Release checklist

Vercel deploys every branch to a preview and `main` to production (https://social.karthiq.in).
Nothing reaches `main` without a pull request whose **Checks** are green.

## Every pull request

GitHub runs `.github/workflows/checks.yml` on each push. Each job is one item:

| Check | What it catches |
| --- | --- |
| No secrets committed | Key-like strings (Razorpay, MongoDB, Google, Cloudinary, QStash, private keys) and committed `.env` files. `scripts/check-secrets.mjs` |
| Typecheck | Type errors, including Next's route types |
| Lint | ESLint (Next core web vitals + TypeScript) |
| Unit tests | `npm test`: every file in `tests/` |
| Payments and security | Billing, access and CSP tests by name (`npm run test:payments`), plus `scripts/check-payments.mjs`: secrets read only in `server/env.ts`, no client component imports `server/`, every server action checks the caller, the webhook verifies the raw body with a constant-time compare, Checkout allowed by the CSP |
| Dependency audit | High or critical advisories in runtime dependencies |
| Production build | `next build` with no keys (the demo-mode site) |
| All checks passed | The one check to require on `main` |

Run them locally before pushing:

```sh
node scripts/check-secrets.mjs && npm run typecheck && npm run lint && npm test && npm run test:payments && node scripts/check-payments.mjs && npm run build
```

Then open the Vercel preview and tick the pull request template.

## Make GitHub enforce it (one-time, repository settings)

1. **Settings → Branches → Add branch ruleset** (or classic protection) for `main`.
2. Require a pull request before merging.
3. Require status checks to pass: add **All checks passed**.
4. Optionally block force pushes and deletions.

With that on, a red check can't be merged, so it can't reach production.

## Going live with payments (Razorpay)

1. Create the Pro plans and the webhook in Razorpay **test mode** first. Previews sit behind Vercel's login, which
   Razorpay's webhook can't get past, so put the **test** keys in Vercel's **Production** environment and pay with a
   test card or UPI on https://social.karthiq.in (the Billing page shows a "Test mode" badge). Razorpay also needs the
   website verified before it issues live keys, which can take a few working days.
2. Check on `/billing`: upgrade (monthly and yearly), the webhook marks Pro active, cancel shows "Pro until …", a failed payment is handled.
3. Create the same plans and webhook in **live mode** and swap the live keys into Vercel's **Production**
   environment (subscriptions made with test keys never count as Pro under live keys). Redeploy.
4. Do one real ₹ payment, then refund it from the Razorpay dashboard and confirm `/refunds` describes what happened.
5. Razorpay's website check needs these pages live on the domain you registered: About (`/about`), Contact
   (`/contact`), Pricing (`/pricing`), Terms (`/terms`), Privacy (`/privacy`) and Cancellation & refunds (`/refunds`,
   which also covers delivery). In the Razorpay dashboard, also upload a sample invoice and give Razorpay a test Google
   account to sign in with, since paying needs a sign-in.

## After a deploy

- `/setup` (admins) shows every service as expected.
- Sign in, open `/dashboard`, `/billing`; sign out.
- Vercel → Logs: no new errors in the first few minutes.
