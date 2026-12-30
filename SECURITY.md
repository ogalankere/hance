# Security model

The rule that matters: **the database enforces who can see what, not the UI.** Hiding a button is cosmetic; every table has row-level security, and the checks run inside Postgres for every query from every user.

## Who can do what

| | Admin | Freelancer | Client |
|---|---|---|---|
| Requests | all | only ones assigned to them; may move status to in-progress / QA / ready-for-review | only their company's; may create (if subscription active), approve or request changes on work in review |
| Messages | all | only on their assigned requests; can only write *internal* notes | only their company's non-internal messages |
| Files | all | only files on their assigned requests; can upload deliverables | only their company's; can upload |
| Billing data | all | none | own company's only, read-only |
| Roles / invites | yes (via RPC) | no | no |
| Audit log | read | no | no |

## How it's enforced

- **Roles come from the `profiles` table**, which users cannot edit (column grants + a guard trigger). They are *not* read from the login token, because token metadata can be user-edited.
- **A brand-new account sees nothing.** No invite, no company, zero rows. Public sign-up is disabled; invites are the only way in.
- **Invites:** single-use, expire in 7 days, only the SHA-256 hash is stored, and only the exact invited email can accept. All failures return one generic error.
- **Billing fields** (`stripe_*`, `subscription_status`, plan, status) can only be written by the service role, which is used only by the Stripe webhook / return route. A client can't mark themselves paid.
- **Stripe:** card data never touches this app (Stripe-hosted checkout and portal). The webhook verifies Stripe's signature on the raw body, records every event ID once (replays are no-ops), and returns 500 on failure so Stripe retries. The return route confirms the session with Stripe and checks it belongs to the caller's company.
- **Files:** private bucket, no public URLs. Access is by signed links that expire in 5 minutes, and the storage policy requires the file's row in `assets` to be visible to the caller. Folder = company ID, enforced by a CHECK constraint. 50 MB limit and a MIME allow-list (no SVG/HTML).
- **Cross-tenant integrity:** a message/file/feedback row can't point at another company's request (trigger).
- **Audit trail:** changes to clients, requests, profiles, invites and assets are logged (who, when, which columns). The log is append-only for everyone, including admins.
- **Web layer:** nonce-based Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, CSRF origin checks on server actions and POST routes, open-redirect protection on `next=`, zod validation on every input, generic error messages.
- **Secrets:** the service-role client lives in a `server-only` module, so a client-side import fails the build.

## Known limits (be aware)

- The app code has not been run end to end (see README). The *database* rules are tested; re-run `npm run test:db` after any change to the migrations.
- A client who skips the UI can set their own `onboarding_done` flag. They still cannot create requests without an active subscription (that is enforced in the database).
- Freelancers can read the names of people at companies they work for (the `people` view) but not emails or billing.
- No 2FA inside the app, no virus scanning on uploads, no per-IP rate limiting beyond Supabase Auth's built-in limits. Put Vercel's firewall / Cloudflare in front if you see abuse.
- I can't see how ecomflow or any other product secures its systems, so this is a sound baseline, not a claim of parity. Before you take real payments at scale, have a security professional review it.

## Before launch

1. Turn on MFA for your Supabase, Stripe, Vercel, GitHub and email accounts.
2. Enable Supabase backups (Pro plan: point-in-time recovery) and test a restore once.
3. Add error monitoring (Sentry or similar) and watch the Stripe webhook delivery log.
4. Publish a Privacy Policy and Terms (you collect names, emails and client brand files).
5. Rotate any key that has ever been pasted into chat, a ticket or a screenshot.
