> **Going online?** Read `DEPLOY.md` first. It is the browser-only route (GitHub + Vercel). The rest of this file is for running on a computer.

# hance portal (production build)

Your client hub: requests, calendar, inbox, files, onboarding, team and Stripe billing, with real logins and per-client data isolation.

**Stack:** Next.js 15 (App Router) · Supabase (Postgres, auth, private file storage) · Stripe (hosted checkout, billing portal, webhooks) · Vercel.

## What is verified, and what isn't 

| Part | Status |
|---|---|
| Database schema, row-level security, invite flow, storage rules | **Tested.** `npm run test:db` spins up a throwaway Postgres 16 and runs 137 checks (client A can't see client B, freelancers only see assigned work, nobody can edit billing fields or roles, invites are single-use, and more). All pass. |
| Next.js app (pages, actions, Stripe routes) | **Written but never run.** I had no network in my build environment, so I could not `npm install`, build, or click through it. Syntax and references were checked, nothing more. Expect a small number of first-build fixes. |
| Stripe flow | **Not run.** Follow "First-run checklist" below in Stripe *test mode* before taking real money. |
| Email notifications | **Not built.** The toggles in Settings are stored but nothing sends mail yet. |

## 1. Supabase

1. Create a project. Pick the region closest to your clients.
2. **Authentication → Providers → Email:** turn **off** "Allow new users to sign up". Access is by invitation only.
3. **Authentication → URL Configuration:** Site URL = your app URL. Add `https://YOUR-DOMAIN/auth/confirm**` (and `http://localhost:3000/auth/confirm**` for dev) to Redirect URLs.
4. **Authentication → Email Templates.** Link the buttons like this (check the variable names in your dashboard):
   - *Magic Link:* `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Sign in to hance</a>`
   - *Invite user:* `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Accept your invite</a>`
5. **Project Settings → Auth → SMTP:** add a real email provider (Resend, Postmark…). The built-in mailer is heavily rate-limited and not meant for production.
6. **SQL editor:** run `supabase/migrations/0001_schema.sql`, then `0002_rls.sql`, `0003_storage.sql` and `0004_waitlist.sql`. (Or use the Supabase CLI: `supabase db push`.)
7. **Make yourself admin.** Authentication → Users → *Add user* (your email, auto-confirm). Then in the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@yourdomain.com';
   ```
   This is the only time you do it by hand. After that, invite everyone from the Clients and Team pages.

## 2. Stripe

1. In **test mode**, create three Products with a recurring Price each (your Starter / Growth / Scale plans). Copy the three `price_...` IDs.
2. **Settings → Payment methods:** switch on what you want (cards, Apple Pay, Google Pay, bank debit, Link, PayPal where available). Checkout shows them automatically; no code change.
3. **Settings → Billing → Customer portal:** enable it (update card, view invoices, cancel).
4. **Developers → Webhooks → Add endpoint:** `https://YOUR-DOMAIN/api/stripe/webhook`, events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`. Copy the signing secret (`whsec_...`).
5. Local testing: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, and use test card `4242 4242 4242 4242`.

## 3. Run it

```bash
cp .env.example .env.local     # fill in the values
npm install
npm run dev                    # http://localhost:3000
npm run typecheck
npm run test:db                # needs Postgres 16 installed locally
```

## 4. Deploy (Vercel)

Import the repo, add every variable from `.env.example` in **Project → Settings → Environment Variables** (mark `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` as *Sensitive*), set `NEXT_PUBLIC_SITE_URL` to your real domain, deploy, then switch Stripe to live mode with live keys, a live webhook and live Price IDs.

## 5. First-run checklist (do all of it in test mode)

- [ ] Log in as admin with a magic link.
- [ ] Invite a *second email you own* as a client. Open the email, accept, finish onboarding, pay with a test card.
- [ ] The client lands in their workspace; Stripe webhook shows **200** in the Stripe dashboard; Billing shows "active".
- [ ] As the client, create a request. As admin, assign it to a freelancer (invite another test email).
- [ ] As the freelancer: you see only that request. Move it to QA → Ready for client.
- [ ] As the client: you see "In progress" (not "In QA"), approve it, leave feedback.
- [ ] Invite a *second* test client and confirm they see **none** of the first client's requests, messages or files.
- [ ] Upload a file as a client; open it (link expires after 5 minutes).

## Folder map

```
supabase/migrations   schema, security rules, storage rules  (the important part)
supabase/tests        throwaway-Postgres test harness (npm run test:db)
src/middleware.ts     login gate + security headers (CSP with nonce)
src/app/actions.ts    every mutation (validated, runs as the user)
src/app/api/stripe    checkout, billing portal, return, webhook
src/lib/stripe.ts     the only code that writes billing fields (service role)
src/app/(app)/*       dashboard pages, role-aware
```

## Not built yet (honest list)

Email notifications · 2FA for admins (turn on MFA in Supabase/Stripe/Vercel/GitHub accounts meanwhile) · live updates (pages refresh on action) · virus scanning of uploads · audit-log viewer (the data is recorded, there's no screen) · data export/delete tools · Privacy/Terms pages · mobile polish · automated tests for the app code (the database has them).
