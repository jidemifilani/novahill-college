import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { getNewsForEdit } from '@/server/content-service';
import { buildImageLibrary } from '@/server/image-library';

import { NewsForm } from '../news-form';

export const metadata: Metadata = { title: 'Edit story' };

export default async function EditNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('news.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let post;
  try {
    post = await getNewsForEdit(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  // Only editors see the form, so only they need the pictures to choose from.
  const library = can(user, 'news.update') ? await buildImageLibrary(actorFromUser(user)) : null;

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/news', label: 'All stories' }}
        title={post.title}
        actions={
          <>
            {post.status === 'PUBLISHED' ? (
              <Link
                href={`/news/${post.slug}`}
                className={buttonClasses('secondary', 'sm')}
                target="_blank"
                rel="noopener"
              >
                <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View on website
              </Link>
            ) : null}
            {can(user, 'news.delete') ? (
              <ApiAction
                endpoint={`/api/admin/news/${post.id}`}
                method="DELETE"
                success="Story archived"
                redirectTo="/admin/news"
                confirm={{
                  title: 'Archive this story?',
                  description: 'It is removed from the website straight away.',
                  confirmLabel: 'Archive',
                }}
              >
                Archive
              </ApiAction>
            ) : null}
          </>
        }
      />
      {library ? (
        <NewsForm
          postId={post.id}
          canPublish={can(user, 'news.publish')}
          library={library}
          canUpload={can(user, 'content.manage')}
          defaults={{
            title: post.title,
            excerpt: post.excerpt,
            body: post.body,
            category: post.category,
            coverImage: post.coverImage ?? '',
            featured: post.featured,
            publish: post.status === 'PUBLISHED',
          }}
        />
      ) : (
        <p className="text-muted">Your role can read stories but not edit them.</p>
      )}
    </>
  );
}
