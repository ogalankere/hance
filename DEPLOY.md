# Put hance online (no terminal, no Node on your Mac)

You will do everything in a web browser. One site, one address:
`yourdomain.com` = landing page, `/waitlist`, `/hub`, `/login`, and the portal at `/dashboard`.

## 0. What you need (all have free tiers to start)
GitHub account, Vercel account (sign in with GitHub), your Supabase project, your domain, and a Stripe account (test mode is fine to start).

## 1. Supabase (once)
1. SQL Editor: paste and run, in order, `supabase/migrations/0001_schema.sql`, `0002_rls.sql`, `0003_storage.sql`, `0004_waitlist.sql`. (If you already ran these, skip. Never re-run 0001 on a database with data.)
2. Make yourself admin: sign in once on the live site, then SQL Editor: `update public.profiles set role='admin' where email='YOU@EMAIL.COM';`
3. Authentication → URL Configuration (after step 3 below, when you know your address):
   - **Site URL:** `https://yourdomain.com`
   - **Redirect URLs:** add `https://yourdomain.com/auth/confirm**`
4. Settings → API: copy the Project URL and the **publishable** key (public) and the **secret** key (private). Never paste the secret key into chat, GitHub or any page.

## 2. Upload the code to GitHub (browser only)
1. github.com → New repository → name `hance`, **Private** → Create.
2. Unzip `hance-web.zip` on your Mac. In the new repo click **uploading an existing file**, drag in the *contents* of the unzipped folder (the files and folders inside `hance-web`, not the folder itself), then **Commit changes**.
   - Hidden files do not show in Finder: press Cmd+Shift+. to see them. You do **not** need `.env.example` uploaded. Never upload a real `.env` file.
   - GitHub's web uploader allows about 100 files at once. If it complains, upload `src` and `supabase` folders in a second batch.

## 3. Deploy on Vercel
1. vercel.com → Add New → Project → pick the `hance` repo → Import. Framework should say **Next.js**.
2. Before pressing Deploy, open **Environment Variables** and add (mark the three SERVER ones *Sensitive*):

| Name | Value |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Project URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | the **publishable** key |
| NEXT_PUBLIC_SITE_URL | `https://yourdomain.com` |
| NEXT_PUBLIC_CONTACT_EMAIL | optional, e.g. hello@yourdomain.com |
| NEXT_PUBLIC_SHOW_PRICING | `false` until prices are final |
| SUPABASE_SERVICE_ROLE_KEY | the **secret** key (SERVER) |
| STRIPE_SECRET_KEY | `sk_test_...` for now (SERVER) |
| STRIPE_WEBHOOK_SECRET | fill after step 5 (SERVER) |
| STRIPE_PRICE_STARTER / _GROWTH / _SCALE | Price IDs from Stripe |

3. Deploy. You get a `something.vercel.app` address: the landing page should load. Use it until your domain is connected (set Site URL / Redirect URLs to it temporarily).

## 4. Connect your domain
Vercel → Project → Settings → Domains → add `yourdomain.com` (and `www`). Vercel shows the DNS records to add at your registrar (usually an A record and a CNAME). When it turns green, update `NEXT_PUBLIC_SITE_URL` and the Supabase URLs from step 1.3 to the real domain, then Deployments → Redeploy.

## 5. Stripe webhook
Stripe → Developers → Webhooks → Add endpoint: `https://yourdomain.com/api/stripe/webhook`, events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`. Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET` in Vercel, then Redeploy.

## 6. Test checklist
- [ ] `/` loads, "Join the waiting list" works, the row appears in Supabase → Table Editor → waitlist
- [ ] Same email twice still says thank you (only one row)
- [ ] `/login` sends you a link; the link lands on `/dashboard`; your role shows as admin
- [ ] Logged out, opening `/dashboard` sends you to `/login`
- [ ] Invite a test client from Clients, open the invite link in a private window
- [ ] Stripe test card `4242 4242 4242 4242` completes checkout, and billing shows active
- [ ] Before real clients: Supabase custom SMTP (so login emails are not rate-limited), Stripe live keys, privacy/terms reviewed

## Notes
- Public pages are plain files in `public/site/`. The form settings come from the environment variables above, via `/config.js` (public values only).
- Waiting-list signups are read in Supabase (Table Editor → waitlist) or exported as CSV.
