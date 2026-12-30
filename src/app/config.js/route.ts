import { NextResponse } from 'next/server';

// Public settings for the marketing pages' waiting-list form. Everything here is PUBLIC by design:
// the publishable key can only add a waiting-list row (row-level security enforces that).
// The secret/service_role key is never read here.
export const dynamic = 'force-dynamic';

export function GET() {
  const cfg = {
    SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    SUPABASE_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '',
    SHOW_PRICING: process.env.NEXT_PUBLIC_SHOW_PRICING !== 'false',
  };
  return new NextResponse('window.HANCE_CONFIG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';', {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
