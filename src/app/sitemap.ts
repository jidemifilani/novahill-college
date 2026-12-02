import type { MetadataRoute } from 'next';

import { serverEnv } from '@/lib/env';
import { dynamicSitemapRows } from '@/server/seo-service';
import { getContentSettings } from '@/server/site-settings';

// Built per request from the database, so new stories appear without a deploy.
export const dynamic = 'force-dynamic';

const STATIC_PAGES: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/admissions', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/admissions/apply', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/about', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/academics', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/student-life', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/news', priority: 0.6, changeFrequency: 'weekly' },
  { path: '/events', priority: 0.6, changeFrequency: 'weekly' },
  { path: '/academics/results', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/gallery', priority: 0.5, changeFrequency: 'weekly' },
  { path: '/credits', priority: 0.1, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/app', priority: 0.4, changeFrequency: 'monthly' },
  { path: '/privacy', priority: 0.2, changeFrequency: 'monthly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if ((await getContentSettings()).visibility !== 'public') return [];
  const base = serverEnv.APP_URL.replace(/\/$/, '');
  const now = new Date();
  const rows = await dynamicSitemapRows();
  return [
    ...STATIC_PAGES.map((page) => ({
      url: `${base}${page.path}`,
      lastModified: now,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    })),
    ...rows.map((row) => ({
      url: `${base}${row.path}`,
      lastModified: row.lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ];
}
