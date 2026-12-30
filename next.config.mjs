/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self)' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];
// The Content-Security-Policy (with a per-request nonce) is set in src/middleware.ts.
export default {
  poweredByHeader: false,
  reactStrictMode: true,
  // Clean addresses for the public pages (the HTML files live in /public/site).
  async rewrites() {
    return { beforeFiles: [
      { source: '/', destination: '/site/index.html' },
      { source: '/waitlist', destination: '/site/waitlist.html' },
      { source: '/hub', destination: '/site/hub.html' },
      { source: '/privacy', destination: '/site/privacy.html' },
      { source: '/terms', destination: '/site/terms.html' },
    ] };
  },
  async headers() { return [{ source: '/:path*', headers: securityHeaders }]; },
};
