## What changes and why

<!-- One or two sentences. Link the issue if there is one. -->

## Checklist

GitHub runs these on every push; the pull request can merge only when **All checks passed** is green.
Vercel builds production from `main`, so this is the checklist before anything reaches the live site.

- [ ] **Checks** all green: no secrets committed, typecheck, lint, unit tests, payments and security, dependency audit, production build
- [ ] **Preview** opened on the Vercel preview link, on desktop and on a phone

**Security and privacy**
- [ ] New pages, actions and API routes check who is calling (`requireUser` / `authorize`), and data is read through a `WorkspaceScope`
- [ ] No keys, emails or personal data in code (keys go in Vercel's environment variables)
- [ ] User input is validated on the server; nothing trusts ids or amounts sent by the browser

**Sign-in and accounts** (skip if this doesn't touch sign-in, sign-up or passwords)
- [ ] Signed-out actions are in a `@public-actions` file and throttled; answers don't reveal whether an email has an account
- [ ] Passwords only go through `hashPassword` / `verifyPassword`; never logged, echoed back or stored as typed
- [ ] Emailed links are used on a button press (POST), not on page load
- [ ] Tested on the preview: sign up, confirm, sign in, wrong password, forgot password, and Google with the same address

**Payments** (skip if this doesn't touch billing)
- [ ] Prices and plan ids are chosen on the server, never taken from the browser
- [ ] Payment and webhook signatures are verified with the secret before anything is saved
- [ ] Webhook events are handled once (event id stored) and always answer 2xx when handled or ignored
- [ ] Tested end to end with Razorpay **test** keys (test card or UPI), including upgrade, renewal state and cancel
- [ ] Live keys go in Vercel only after Razorpay has verified the website, and never in a preview

**Docs**
- [ ] README, ARCHITECTURE, `.env.example` and the Setup page match the change (new env vars listed by name)
- [ ] Legal pages updated if what's collected, charged or refunded changed
