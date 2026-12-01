import type { Metadata } from 'next';
import Link from 'next/link';
import { Newspaper } from 'lucide-react';

import { NewsCard } from '@/components/site/blocks';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { Pagination } from '@/components/ui/table';
import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { NewsCategory } from '@/generated/prisma/enums';
import { listPublishedNews } from '@/server/content-service';

export const metadata: Metadata = {
  title: 'News',
  description: 'Stories from the classroom, the sports field and the wider school community.',
};

const CATEGORIES = Object.keys(NEWS_CATEGORY_LABEL) as NewsCategory[];

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const category = CATEGORIES.find((value) => value === params.category);
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const result = await listPublishedNews({ category, page, pageSize: 9 });
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const hrefFor = (target: number) =>
    `/news?${new URLSearchParams({ ...(category ? { category } : {}), page: String(target) })}`;

  return (
    <Section className="pt-14 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>News</Eyebrow>
        <h1 className="text-headline text-fg">What is happening at school</h1>
      </div>

      <nav aria-label="News categories" className="mb-8">
        <ul className="flex flex-wrap gap-2">
          {[undefined, ...CATEGORIES].map((value) => {
            const active = value === category;
            return (
              <li key={value ?? 'all'}>
                <Link
                  href={value ? `/news?category=${value}` : '/news'}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'press nav-weight inline-flex min-h-11 items-center rounded-(--radius-control) px-4 text-sm',
                    active ? 'bg-accent text-on-accent' : 'glass text-muted hover:text-fg',
                  )}
                >
                  {value ? NEWS_CATEGORY_LABEL[value] : 'All stories'}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {result.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Newspaper}
            title="No stories here yet"
            action={
              <Link className="text-accent-text font-semibold underline" href="/news">
                See all stories
              </Link>
            }
          >
            {category
              ? `Nothing has been published under ${NEWS_CATEGORY_LABEL[category]} yet.`
              : 'Stories will appear here soon.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {result.items.map((post, index) => (
            <NewsCard key={post.id} post={post} large={index === 0 && page === 1 && !category} />
          ))}
        </div>
      )}

      <div className="mt-8">
        <Pagination
          page={page}
          totalPages={totalPages}
          hrefFor={hrefFor}
          total={result.total}
          noun="stories"
        />
      </div>
    </Section>
  );
}
