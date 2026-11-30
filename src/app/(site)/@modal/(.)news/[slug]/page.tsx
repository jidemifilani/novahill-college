import { NewsCover } from '@/components/site/blocks';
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
  const { post, cover } = result;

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
        {cover ? (
          <figure className="m-0 flex flex-col gap-2">
            <div className="bg-surface-strong relative aspect-[16/7] overflow-hidden rounded-xl">
              <NewsCover cover={cover} sizes="(min-width: 768px) 42rem, 100vw" eager />
            </div>
            {cover.credit ? (
              <figcaption className="text-subtle text-sm">{cover.credit}</figcaption>
            ) : null}
          </figure>
        ) : null}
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
