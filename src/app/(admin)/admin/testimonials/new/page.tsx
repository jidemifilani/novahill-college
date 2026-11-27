import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { TestimonialForm } from '../testimonial-form';

export const metadata: Metadata = { title: 'Add testimonial' };

export default async function NewTestimonialPage() {
  await requireStaffPermission('testimonial.manage');
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/testimonials', label: 'Testimonials' }}
        title="Add a testimonial"
      />
      <TestimonialForm
        defaults={{
          quote: '',
          name: '',
          role: '',
          consentConfirmed: false,
          isPublished: true,
          sortOrder: 0,
        }}
      />
    </>
  );
}
