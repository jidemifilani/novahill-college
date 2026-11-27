import type { NextConfig } from 'next';

/**
 * Next.js configuration.
 *
 * - View Transitions need no flag in Next 16.4: React 19.3 ships
 *   `<ViewTransition>` and App Router navigations are transitions already.
 * - Prisma's driver adapter, `pg`, bcrypt and nodemailer stay on Node.
 * - Static security headers apply to every response. The Content-Security-Policy
 *   carries a per-request nonce, so it is set in `src/proxy.ts` instead.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: [
    '@prisma/client',
    '@prisma/adapter-pg',
    'pg',
    'bcryptjs',
    'nodemailer',
    'sharp',
  ],
  typescript: {
    ignoreBuildErrors: false,
  },
  // 50 serves low-data mode, 75 everyone else (src/lib/low-data.ts).
  images: { qualities: [50, 75] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), geolocation=(), payment=(), microphone=(self)',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // The browser must always check for a new service worker.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, max-age=0' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
    ];
  },
};

export default nextConfig;
