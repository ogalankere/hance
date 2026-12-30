import 'server-only';
import Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PLANS, planForPrice, priceIdFor, type PlanKey } from '@/lib/plans';

let _s: Stripe | null = null;
/** Card details never touch hance: payment happens on Stripe's own hosted pages. We only ever hold Stripe IDs. */
export const stripe = () => (_s ??= new Stripe(process.env.STRIPE_SECRET_KEY!));

/** Live prices straight from Stripe, so the amounts you charge and the amounts you show can never drift apart. */
export async function getPrices(): Promise<Record<PlanKey, string>> {
  const out = {} as Record<PlanKey, string>;
  await Promise.all((Object.keys(PLANS) as PlanKey[]).map(async (k) => {
    const id = priceIdFor(k);
    if (!id) { out[k] = '—'; return; }
    try {
      const p = await stripe().prices.retrieve(id);
      const amt = new Intl.NumberFormat('en-US', { style: 'currency', currency: p.currency, maximumFractionDigits: 0 }).format((p.unit_amount ?? 0) / 100);
      out[k] = `${amt}/${p.recurring?.interval ?? 'mo'}`;
    } catch { out[k] = '—'; }
  }));
  return out;
}

/** Copy a Stripe subscription onto our clients row. Only ever called from server code with the service role. */
export async function syncSubscription(sub: Stripe.Subscription) {
  const admin = supabaseAdmin();
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let clientId: string | null = (sub.metadata?.client_id as string) || null;
  if (!clientId) {
    const { data } = await admin.from('clients').select('id').eq('stripe_customer_id', customerId).maybeSingle();
    clientId = data?.id ?? null;
  }
  if (!clientId) { console.warn('[stripe] subscription for unknown customer', customerId); return; }
  // Don't trust metadata alone: the row must be unlinked or already linked to this same Stripe customer.
  const { data: row } = await admin.from('clients').select('id,stripe_customer_id').eq('id', clientId).single();
  if (!row || (row.stripe_customer_id && row.stripe_customer_id !== customerId)) {
    console.error('[stripe] customer/client mismatch, ignoring', clientId, customerId); return;
  }
  const item: any = sub.items.data[0];
  const plan = planForPrice(item?.price?.id);
  const end = (sub as any).current_period_end ?? item?.current_period_end; // moved onto items in newer API versions
  const patch: Record<string, any> = {
    stripe_customer_id: customerId, stripe_subscription_id: sub.id, subscription_status: sub.status,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
  };
  if (plan) patch.plan = plan;
  if (['active', 'trialing'].includes(sub.status)) patch.status = 'active';
  else if (sub.status === 'canceled') patch.status = 'cancelled';
  else if (['past_due', 'unpaid', 'paused'].includes(sub.status)) patch.status = 'paused';
  const { error } = await admin.from('clients').update(patch).eq('id', clientId);
  if (error) throw error;
}

export async function syncInvoice(inv: Stripe.Invoice) {
  const admin = supabaseAdmin();
  const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
  if (!customerId) return;
  const { data } = await admin.from('clients').select('id').eq('stripe_customer_id', customerId).maybeSingle();
  if (!data) return;
  const { error } = await admin.from('invoices').upsert({
    id: inv.id, client_id: data.id, amount_due: inv.amount_due ?? 0, amount_paid: inv.amount_paid ?? 0,
    currency: inv.currency ?? 'usd', status: inv.status ?? null, hosted_invoice_url: inv.hosted_invoice_url ?? null,
    created_at: new Date((inv.created ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
  });
  if (error) throw error;
}
