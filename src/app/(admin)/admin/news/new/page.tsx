import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { buildImageLibrary } from '@/server/image-library';

import { NewsForm } from '../news-form';

export const metadata: Metadata = { title: 'Write a story' };

export default async function NewNewsPage() {
  const user = await requireStaffPermission('news.create');
  const library = await buildImageLibrary(actorFromUser(user));
  return (
    <>
      <AdminPageHeader back={{ href: '/admin/news', label: 'All stories' }} title="Write a story" />
      <NewsForm
        canPublish={can(user, 'news.publish')}
        library={library}
        canUpload={can(user, 'content.manage')}
        defaults={{
          title: '',
          excerpt: '',
          body: '',
          category: 'COMMUNITY',
          coverImage: '',
          featured: false,
          publish: false,
        }}
      />
    </>
  );
}
