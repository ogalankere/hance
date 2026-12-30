import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';
import { safeNext } from '@/lib/status';

// Email links land here: we exchange the one-time token for a session cookie, then send the user on.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const origin = req.nextUrl.origin;
  const token_hash = sp.get('token_hash');
  const type = sp.get('type') as EmailOtpType | null;
  const code = sp.get('code');

  let next = '/dashboard';
  const raw = sp.get('next');
  if (raw) { try { const u = new URL(raw, origin); if (u.origin === origin) next = safeNext(u.pathname + u.search); } catch { /* ignore */ } }

  const sb = await supabaseServer();
  let failed = true;
  if (token_hash && type) failed = !!(await sb.auth.verifyOtp({ type, token_hash })).error;
  else if (code) failed = !!(await sb.auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(new URL(failed ? '/login?error=link' : next, origin), 303);
}
