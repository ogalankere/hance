import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Public marketing pages (static HTML in /public/site, served by rewrites in next.config.mjs).
// They load their own scripts from this site, so they get a simpler CSP than the app pages.
const MARKETING = /^\/(?:waitlist|hub|privacy|terms|config\.js)?$/;
const MARKETING_CSP = [
  `default-src 'self'`,
  `script-src 'self'`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `font-src https://fonts.gstatic.com`,
  `img-src 'self' data:`,
  `connect-src 'self' https://*.supabase.co`,
  `form-action 'self'`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
  `object-src 'none'`,
].join('; ');

// Pages that work without a session. Everything else redirects to /login.
const PUBLIC = [/^\/login$/, /^\/auth\//, /^\/invite\//, /^\/api\/stripe\/webhook$/, /^\/config\.js$/];

export async function middleware(req: NextRequest) {
  try {
    return await run(req);
  } catch (e) {
    // Never show a bare 500: say what is wrong so it can be fixed (no secrets are printed).
    const missing = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].filter((k) => !process.env[k]);
    console.error('middleware failed', missing.length ? 'missing env: ' + missing.join(', ') : String(e));
    return new NextResponse(
      missing.length
        ? 'Setup incomplete: missing environment variable(s): ' + missing.join(', ') + '. Add them in Vercel, then redeploy.'
        : 'Temporary error. Please try again.',
      { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }
    );
  }
}

async function run(req: NextRequest) {
  // Marketing pages need no session check at all.
  if (MARKETING.test(req.nextUrl.pathname)) {
    const r = NextResponse.next();
    r.headers.set('Content-Security-Policy', MARKETING_CSP);
    return r;
  }
  // Per-request nonce so only OUR scripts run (no inline-script injection).
  const nonce = btoa(crypto.randomUUID());
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const dev = process.env.NODE_ENV !== 'production';
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${supa}`,
    `font-src 'self' data:`,
    `connect-src 'self' ${supa} ${supa.replace('https://', 'wss://')}`,
    `form-action 'self' https://checkout.stripe.com https://billing.stripe.com`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `object-src 'none'`,
  ].join('; ');

  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  let res = NextResponse.next({ request: { headers } });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: { headers } });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser(); // also refreshes the session cookie

  const path = req.nextUrl.pathname;
  if (!user && !PUBLIC.some((r) => r.test(path))) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  if (user && path === '/login') {
    const url = req.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|site/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'] };
