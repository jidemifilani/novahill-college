import { HoloArt } from '@/components/ui/holo-art';
import { RoutePanel } from '@/components/ui/route-panel';
import { Badge } from '@/components/ui/surface';
import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { formatDateLong, paragraphs } from '@/lib/utils';
import { getPublishedNews } from '@/server/content-service';

/** A news story opened from a list: the same story, in a panel over the list. */
export default async function NewsPanel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getPublishedNews(slug);
  // An unknown story falls back to nothing here; the full page shows its 404.
  if (!result) return null;
  const { post } = result;

  return (
    <RoutePanel path={`/news/${post.slug}`} title={post.title}>
      <article className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={post.category === 'ANNOUNCEMENT' ? 'gold' : 'accent'}>
            {NEWS_CATEGORY_LABEL[post.category]}
          </Badge>
          <time className="text-subtle text-sm" dateTime={post.publishedAt?.toISOString()}>
            {formatDateLong(post.publishedAt)}
          </time>
        </div>
        <p className="text-muted text-lg">{post.excerpt}</p>
        <div className="glass aspect-[16/7] overflow-hidden rounded-xl">
          <HoloArt seed={post.slug} density={20} />
        </div>
        <div className="prose-school text-fg text-[1.0625rem] leading-[1.75]">
          {paragraphs(post.body).map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
        {post.author ? (
          <p className="border-line text-muted border-t pt-4 text-sm">
            Written by{' '}
            <span className="text-fg font-medium">{`${post.author.firstName} ${post.author.lastName}`}</span>
            {post.author.jobTitle ? `, ${post.author.jobTitle}` : ''}
          </p>
        ) : null}
      </article>
    </RoutePanel>
  );
}
