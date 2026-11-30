import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ViewTransition } from 'react';

import { NewsCard, NewsCover } from '@/components/site/blocks';
import { JsonLd } from '@/components/site/json-ld';
import { Badge, Section } from '@/components/ui/surface';
import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { serverEnv } from '@/lib/env';
import { formatDateLong, paragraphs } from '@/lib/utils';
import { getPublishedNews } from '@/server/content-service';
import { getSchoolProfile } from '@/server/settings-service';

type Params = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => {
  const { slug } = await params;
  const result = await getPublishedNews(slug);
  if (!result) return { title: 'Story not found' };
  return { title: result.post.title, description: result.post.excerpt };
};

export default async function NewsArticlePage({ params }: Params) {
  const { slug } = await params;
  const result = await getPublishedNews(slug);
  if (!result) notFound();
  const { post, cover, related } = result;
  const school = await getSchoolProfile();
  const base = serverEnv.APP_URL.replace(/\/$/, '');

  return (
    <article className="pt-10 sm:pt-14">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: post.title,
          description: post.excerpt,
          datePublished: post.publishedAt?.toISOString(),
          dateModified: post.updatedAt.toISOString(),
          image: cover
            ? `${base}${typeof cover.src === 'string' ? cover.src : cover.src.src}`
            : `${base}/opengraph-image`,
          mainEntityOfPage: `${base}/news/${post.slug}`,
          author: post.author
            ? { '@type': 'Person', name: `${post.author.firstName} ${post.author.lastName}` }
            : { '@type': 'Organization', name: school.schoolName },
          publisher: { '@type': 'Organization', name: school.schoolName, url: base },
        }}
      />
      <Section className="max-w-4xl">
        <Link
          href="/news"
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> All news
        </Link>
        <header className="mt-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={post.category === 'ANNOUNCEMENT' ? 'gold' : 'accent'}>
              {NEWS_CATEGORY_LABEL[post.category]}
            </Badge>
            <time className="text-subtle text-sm" dateTime={post.publishedAt?.toISOString()}>
              {formatDateLong(post.publishedAt)}
            </time>
          </div>
          <h1 className="text-headline text-fg">{post.title}</h1>
          <p className="text-muted text-lg">{post.excerpt}</p>
        </header>
      </Section>

      {cover ? (
        <Section className="mt-8 max-w-5xl">
          <figure className="m-0 flex flex-col gap-2">
            <ViewTransition name={`news-cover-${post.slug}`} share="morph" default="none">
              <div className="bg-surface-strong relative aspect-[16/7] overflow-hidden rounded-xl">
                <NewsCover cover={cover} sizes="(min-width: 1024px) 64rem, 100vw" eager />
              </div>
            </ViewTransition>
            {cover.credit ? (
              <figcaption className="text-subtle text-sm">{cover.credit}</figcaption>
            ) : null}
          </figure>
        </Section>
      ) : null}

      <Section className="mt-10 max-w-3xl">
        <div className="prose-school text-fg text-[1.0625rem] leading-[1.75]">
          {paragraphs(post.body).map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
        {post.author ? (
          <p className="border-line text-muted mt-10 border-t pt-6 text-sm">
            Written by{' '}
            <span className="text-fg font-medium">{`${post.author.firstName} ${post.author.lastName}`}</span>
            {post.author.jobTitle ? `, ${post.author.jobTitle}` : ''}
          </p>
        ) : null}
      </Section>

      {related.length > 0 ? (
        <Section labelledBy="related-heading" className="mt-20">
          <h2 id="related-heading" className="text-title text-fg mb-6">
            More {NEWS_CATEGORY_LABEL[post.category].toLowerCase()} stories
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {related.map((item) => (
              <NewsCard key={item.id} post={item} />
            ))}
          </div>
        </Section>
      ) : null}
    </article>
  );
}
