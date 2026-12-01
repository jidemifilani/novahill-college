import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { OG_SIZE, renderOgCard } from '@/lib/og/card';
import { themeHex } from '@/lib/site-theme/theme';
import { formatDateLong } from '@/lib/utils';
import { getPublishedNews } from '@/server/content-service';
import { getSchoolProfile } from '@/server/settings-service';
import { logoForCard } from '@/server/site-images';
import { getSiteTheme } from '@/server/site-settings';

export const alt = 'News story headline';
export const size = OG_SIZE;
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

export default async function NewsOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [school, result, theme, logo] = await Promise.all([
    getSchoolProfile(),
    getPublishedNews(slug),
    getSiteTheme(),
    logoForCard({ width: 260, height: 84 }),
  ]);
  return renderOgCard({
    schoolName: school.schoolName,
    eyebrow: result ? NEWS_CATEGORY_LABEL[result.post.category] : 'News',
    title: result?.post.title ?? 'School news',
    footer: result?.post.publishedAt ? formatDateLong(result.post.publishedAt) : school.address,
    colours: themeHex(theme),
    logo,
  });
}
