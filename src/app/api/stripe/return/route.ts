import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/session';
import { stripe, syncSubscription } from '@/lib/stripe';

export const runtime = 'nodejs';

// Where Stripe sends the customer after paying. We confirm with Stripe directly (the webhook may lag by a second or two).
export async function GET(req: NextRequest) {
  const v = await getViewer();
  const go = (p: string) => NextResponse.redirect(new URL(p, req.nextUrl.origin), 303);
  if (!v || v.role !== 'client' || !v.client) return go('/login');
  const id = req.nextUrl.searchParams.get('session_id') ?? '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return go('/onboarding');
  try {
    const s = await stripe().checkout.sessions.retrieve(id);
    // The session must belong to THIS user's company, otherwise someone could replay another client's session id.
    if (s.client_reference_id === v.client.id && s.subscription) {
      const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription.id;
      await syncSubscription(await stripe().subscriptions.retrieve(subId));
    }
  } catch (e: any) { console.error('[stripe return]', e?.message); }
  return go(v.client.onboarding_done ? '/billing' : '/onboarding');
}
