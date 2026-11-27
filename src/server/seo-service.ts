import 'server-only';

import { db } from '@/lib/db';

/** Public URLs that change with content, for the sitemap. */
export type SitemapRow = { path: string; lastModified: Date };

export const dynamicSitemapRows = async (): Promise<SitemapRow[]> => {
  const [news, albums] = await Promise.all([
    db.newsPost.findMany({
      where: { deletedAt: null, status: 'PUBLISHED', publishedAt: { lte: new Date() } },
      select: { slug: true, updatedAt: true },
      orderBy: { publishedAt: 'desc' },
      take: 500,
    }),
    db.album.findMany({
      where: { deletedAt: null, isPublished: true },
      select: { slug: true, updatedAt: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  ]);
  return [
    ...news.map((post) => ({ path: `/news/${post.slug}`, lastModified: post.updatedAt })),
    ...albums.map((album) => ({ path: `/gallery/${album.slug}`, lastModified: album.updatedAt })),
  ];
};
