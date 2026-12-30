import { NextResponse, type NextRequest } from 'next/server';
import { getViewer, isPaid } from '@/lib/session';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { isPlan, priceIdFor } from '@/lib/plans';
import { siteUrl } from '@/lib/env';

export const runtime = 'nodejs';
const to = (req: NextRequest, path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin), 303);

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return new NextResponse('Forbidden', { status: 403 }); // CSRF
  const v = await getViewer();
  if (!v || v.role !== 'client' || !v.client) return to(req, '/login');
  if (isPaid(v.client)) return to(req, '/billing');

  const plan = String((await req.formData()).get('plan') ?? '');
  const price = isPlan(plan) ? priceIdFor(plan) : undefined; // only plans WE define, with prices WE configured
  if (!isPlan(plan) || !price) return to(req, '/onboarding?error=' + encodeURIComponent('That plan isn’t available yet.'));

  const admin = supabaseAdmin();
  let customer: string | null = v.client.stripe_customer_id;
  if (!customer) {
    const c = await stripe().customers.create(
      { email: v.profile.email, name: v.client.name, metadata: { client_id: v.client.id } },
      { idempotencyKey: `customer-${v.client.id}` });
    customer = c.id;
    await admin.from('clients').update({ stripe_customer_id: customer }).eq('id', v.client.id);
  }

  const site = siteUrl();
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: v.client.id,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { client_id: v.client.id, plan } },
    allow_promotion_codes: true,
    // Payment methods (cards, Apple Pay, Google Pay, bank debit, Link, PayPal…) are switched on in the Stripe dashboard.
    success_url: `${site}/api/stripe/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/onboarding?error=${encodeURIComponent('Checkout was cancelled. No charge was made.')}`,
  });
  return NextResponse.redirect(session.url!, 303);
}
