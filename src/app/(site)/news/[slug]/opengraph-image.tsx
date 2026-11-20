import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { OG_SIZE, renderOgCard } from '@/lib/og/card';
import { formatDateLong } from '@/lib/utils';
import { getPublishedNews } from '@/server/content-service';
import { getSchoolProfile } from '@/server/settings-service';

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
  const [school, result] = await Promise.all([getSchoolProfile(), getPublishedNews(slug)]);
  return renderOgCard({
    schoolName: school.schoolName,
    eyebrow: result ? NEWS_CATEGORY_LABEL[result.post.category] : 'News',
    title: result?.post.title ?? 'School news',
    footer: result?.post.publishedAt ? formatDateLong(result.post.publishedAt) : school.address,
  });
}
