import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';

import { NewsForm } from '../news-form';

export const metadata: Metadata = { title: 'Write a story' };

export default async function NewNewsPage() {
  const user = await requireStaffPermission('news.create');
  return (
    <>
      <AdminPageHeader back={{ href: '/admin/news', label: 'All stories' }} title="Write a story" />
      <NewsForm
        canPublish={can(user, 'news.publish')}
        defaults={{
          title: '',
          excerpt: '',
          body: '',
          category: 'COMMUNITY',
          featured: false,
          publish: false,
        }}
      />
    </>
  );
}
