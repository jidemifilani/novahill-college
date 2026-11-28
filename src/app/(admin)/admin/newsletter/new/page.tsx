import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDate } from '@/lib/utils';
import { choosablePosts } from '@/server/newsletter-service';
import { getSchoolProfile } from '@/server/settings-service';

import { IssueForm } from '../issue-form';

export const metadata: Metadata = { title: 'New newsletter' };

export default async function NewIssuePage() {
  const user = await requireStaffPermission('newsletter.manage');
  const [posts, school] = await Promise.all([
    choosablePosts(actorFromUser(user)),
    getSchoolProfile(),
  ]);
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/newsletter', label: 'Newsletter' }}
        title="New newsletter"
      />
      <IssueForm
        posts={posts.map((post) => ({
          id: post.id,
          title: post.title,
          date: formatDate(post.publishedAt),
        }))}
        defaults={{
          subject: `News from ${school.schoolName}`,
          intro: `Dear parents and friends of ${school.schoolName},\n\nHere is our news from this term.`,
          postIds: posts.slice(0, 5).map((post) => post.id),
        }}
      />
    </>
  );
}
