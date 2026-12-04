/**
 * Runs on a VPS with `next start` behind Nginx (see deploy/). Keep this a plain object
 * (also what Hostinger's managed Node.js hosting needs, if the site ever moves there).
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: false,
  // the GA4 Data API client is only used on the server (admin dashboard)
  serverExternalPackages: ['@google-analytics/data'],
  // content/*.html and *.json are read at build/run time by lib/content.ts
  outputFileTracingIncludes: { '/**': ['./content/**/*'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000' }],
      },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
  async redirects() {
    // old prototype-style URLs (…/index.html) and the ?lang=en switch
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/:path*/index.html', destination: '/:path*', permanent: true },
      // lead-form consent text links to humaravikalp.org/privacy-policy.html
      { source: '/:slug([a-z0-9-]+).html', destination: '/:slug', permanent: true },
      { source: '/en/:slug([a-z0-9-]+).html', destination: '/en/:slug', permanent: true },
    ];
  },
};

export default nextConfig;
