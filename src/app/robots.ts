import type { MetadataRoute } from 'next';

import { serverEnv } from '@/lib/env';

/** Search engines may index the public site, never the signed-in areas (recommendation 11). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/portal', '/parent', '/staff', '/api/', '/verify/', '/pay/'],
      },
    ],
    sitemap: `${serverEnv.APP_URL}/sitemap.xml`,
    host: serverEnv.APP_URL,
  };
}
