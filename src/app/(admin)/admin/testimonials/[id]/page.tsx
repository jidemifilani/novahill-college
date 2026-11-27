import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { listTestimonials } from '@/server/showcase-service';

import { TestimonialForm } from '../testimonial-form';

export const metadata: Metadata = { title: 'Edit testimonial' };

export default async function EditTestimonialPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('testimonial.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const row = (await listTestimonials(actorFromUser(user))).find((item) => item.id === id);
  if (!row) notFound();

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/testimonials', label: 'Testimonials' }}
        title={`Testimonial from ${row.name}`}
        actions={
          <ApiAction
            endpoint={`/api/admin/testimonials/${row.id}`}
            method="DELETE"
            success="Testimonial removed"
            redirectTo="/admin/testimonials"
            variant="ghost"
            confirm={{
              title: 'Remove this testimonial?',
              description: 'It disappears from the website straight away.',
              confirmLabel: 'Remove',
              tone: 'danger',
            }}
          >
            Remove
          </ApiAction>
        }
      />
      <TestimonialForm
        testimonialId={row.id}
        defaults={{
          quote: row.quote,
          name: row.name,
          role: row.role,
          consentConfirmed: row.consentConfirmed,
          isPublished: row.isPublished,
          sortOrder: row.sortOrder,
        }}
      />
    </>
  );
}
