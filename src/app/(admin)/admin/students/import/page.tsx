import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { StudentImport } from './student-import';

export const metadata: Metadata = { title: 'Import students' };

/** Recommendation 35: load a whole register from a spreadsheet. */
export default async function ImportStudentsPage() {
  await requireStaffPermission('student.create');
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/students', label: 'Students' }}
        title="Import students"
        description="For moving from paper or Excel records. Every row is checked first; nothing is saved unless the whole file is clean. Portal passwords are issued later from each student's page."
      />
      <StudentImport />
    </>
  );
}
