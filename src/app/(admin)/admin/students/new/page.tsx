import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';
import { listClasses } from '@/server/academic-service';

import { StudentForm } from '../student-form';

export const metadata: Metadata = { title: 'Add student' };

export default async function NewStudentPage() {
  await requireStaffPermission('student.create');
  const classes = await listClasses();
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/students', label: 'All students' }}
        title="Add a student"
        description="For students joining outside online admissions. The admission number is assigned automatically."
      />
      <StudentForm
        canSave
        classes={classes.map((item) => ({ id: item.id, name: item.name }))}
        defaults={{
          firstName: '',
          middleName: '',
          lastName: '',
          gender: '' as never,
          dateOfBirth: '',
          classId: '',
          status: 'ACTIVE',
          house: '',
          guardianName: '',
          guardianPhone: '',
          guardianEmail: '',
          address: '',
          stateOfOrigin: '',
          lga: '',
          religion: '',
          bloodGroup: '',
          genotype: '',
          previousSchool: '',
          medicalNotes: '',
          leftOn: '',
          leavingNote: '',
        }}
      />
    </>
  );
}
