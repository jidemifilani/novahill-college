import type { Metadata } from 'next';
import Link from 'next/link';
import { Newspaper, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import { listAllNews } from '@/server/content-service';

export const metadata: Metadata = { title: 'News' };

export default async function AdminNewsPage() {
  const user = await requireStaffPermission('news.read');
  const posts = await listAllNews(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="News"
        description="Stories on the public website. Drafts stay private until published."
        actions={
          can(user, 'news.create') ? (
            <Link href="/admin/news/new" className={buttonClasses('primary', 'sm')}>
              <Plus aria-hidden size={16} strokeWidth={1.75} /> Write a story
            </Link>
          ) : null
        }
      />
      {posts.length === 0 ? (
        <Card>
          <EmptyState icon={Newspaper} title="No stories yet">
            Write the first story: sports results, a trip, an award. Short and specific works best.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="News stories">
          <thead>
            <tr>
              <Th>Headline</Th>
              <Th>Category</Th>
              <Th>Status</Th>
              <Th>Published</Th>
              <Th>Last edited</Th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => (
              <Tr key={post.id}>
                <Td>
                  <Link
                    href={`/admin/news/${post.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {post.title}
                  </Link>
                  {post.featured ? (
                    <Badge tone="gold" className="ml-2">
                      Featured
                    </Badge>
                  ) : null}
                </Td>
                <Td className="text-muted">{NEWS_CATEGORY_LABEL[post.category]}</Td>
                <Td>
                  {post.status === 'PUBLISHED' ? (
                    <Badge tone="success">Published</Badge>
                  ) : (
                    <Badge tone="neutral">Draft</Badge>
                  )}
                </Td>
                <Td className="text-muted">
                  {post.publishedAt ? formatDate(post.publishedAt) : '-'}
                </Td>
                <Td className="text-muted">{formatDate(post.updatedAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
