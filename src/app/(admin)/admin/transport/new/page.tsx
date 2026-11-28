import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { RouteForm } from '../route-form';

export const metadata: Metadata = { title: 'New bus route' };

export default async function NewRoutePage() {
  await requireStaffPermission('transport.manage');
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/transport', label: 'School bus' }}
        title="New bus route"
      />
      <RouteForm
        defaults={{
          code: '',
          name: '',
          description: '',
          morningDeparts: '06:30',
          afternoonDeparts: '14:15',
          feePerTermNaira: 0,
          seats: 30,
          driverName: '',
          driverPhone: '',
          isActive: true,
          stops: [{ id: '', name: '', landmark: '', pickupTime: '', dropoffTime: '' }],
        }}
      />
    </>
  );
}
