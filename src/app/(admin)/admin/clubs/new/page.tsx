import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { ClubForm } from '../club-form';

export const metadata: Metadata = { title: 'New club' };

export default async function NewClubPage() {
  await requireStaffPermission('club.manage');
  return (
    <>
      <AdminPageHeader back={{ href: '/admin/clubs', label: 'Clubs' }} title="New club" />
      <ClubForm
        defaults={{
          name: '',
          description: '',
          meetingDay: 'Thursday',
          meetingTime: '2:30 to 3:30 pm',
          venue: '',
          patronName: '',
          levels: [],
          capacity: null,
          isOpen: true,
          isActive: true,
        }}
      />
    </>
  );
}
