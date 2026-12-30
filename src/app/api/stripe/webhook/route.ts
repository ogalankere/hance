import type Stripe from 'stripe';
import { stripe, syncSubscription, syncInvoice } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.mode === 'subscription' && s.subscription) {
        const id = typeof s.subscription === 'string' ? s.subscription : s.subscription.id;
        await syncSubscription(await stripe().subscriptions.retrieve(id));
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(event.data.object as Stripe.Subscription);
      break;
    case 'invoice.finalized':
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.voided':
    case 'invoice.marked_uncollectible':
      await syncInvoice(event.data.object as Stripe.Invoice);
      break;
    default: break; // everything else is ignored on purpose
  }
}

export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return new Response('Bad request', { status: 400 });

  const raw = await req.text(); // the signature is computed over the exact raw body
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(raw, sig, secret); }
  catch { return new Response('Invalid signature', { status: 400 }); } // anything not signed by Stripe stops here

  const admin = supabaseAdmin();
  // Idempotency: Stripe retries and can deliver an event twice. The primary key makes the second one a no-op.
  const ins = await admin.from('stripe_events').insert({ id: event.id, type: event.type });
  if (ins.error) {
    if (ins.error.code === '23505') return Response.json({ duplicate: true });
    console.error('[webhook] could not record event', ins.error.message);
    return new Response('Error', { status: 500 });
  }
  try { await handle(event); }
  catch (e: any) {
    console.error('[webhook] handler failed', event.type, e?.message);
    await admin.from('stripe_events').delete().eq('id', event.id); // let Stripe retry this one
    return new Response('Error', { status: 500 });
  }
  return Response.json({ received: true });
}
