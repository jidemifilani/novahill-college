import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { JobForm } from '../job-form';

export const metadata: Metadata = { title: 'New vacancy' };

export default async function NewJobPage() {
  await requireStaffPermission('career.manage');
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/careers', label: 'Careers' }}
        title="New vacancy"
        description="Save as a draft to finish later, or choose Open to publish it on the careers page."
      />
      <JobForm
        defaults={{
          title: '',
          department: '',
          type: 'FULL_TIME',
          summary: '',
          description: '',
          requirements: '',
          salaryNote: '',
          closesOn: '',
          status: 'DRAFT',
        }}
      />
    </>
  );
}
