import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/session';
import { stripe } from '@/lib/stripe';
import { siteUrl } from '@/lib/env';

export const runtime = 'nodejs';

// Stripe's hosted billing portal: update card, download invoices, cancel. We never handle the card ourselves.
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return new NextResponse('Forbidden', { status: 403 });
  const v = await getViewer();
  if (!v || v.role !== 'client' || !v.client?.stripe_customer_id) return NextResponse.redirect(new URL('/billing', req.nextUrl.origin), 303);
  const s = await stripe().billingPortal.sessions.create({ customer: v.client.stripe_customer_id, return_url: `${siteUrl()}/billing` });
  return NextResponse.redirect(s.url, 303);
}
