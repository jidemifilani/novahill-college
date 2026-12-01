import type { MetadataRoute } from 'next';

import { serverEnv } from '@/lib/env';
import { getContentSettings } from '@/server/site-settings';

// Follows Content settings, so it is read for each request.
export const dynamic = 'force-dynamic';

/**
 * Search engines may index the public site, never the signed-in areas
 * (recommendation 11). A demonstration site is kept out by the noindex tag on
 * every page: crawling stays allowed, because a crawler that is turned away
 * never sees the tag and may list the address anyway.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const { visibility } = await getContentSettings();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/portal', '/parent', '/staff', '/api/', '/verify/', '/pay/'],
      },
    ],
    ...(visibility === 'public'
      ? { sitemap: `${serverEnv.APP_URL}/sitemap.xml`, host: serverEnv.APP_URL }
      : {}),
  };
}
