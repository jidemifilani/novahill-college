import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';
import { canActOnLevel } from '@/lib/rbac/guard';
import { listAssignableRoles } from '@/server/role-service';

import { NewStaffForm } from '../staff-forms';

export const metadata: Metadata = { title: 'Add staff member' };

export default async function NewStaffPage() {
  const user = await requireStaffPermission('user.create', 'user.assign_roles');
  const roles = await listAssignableRoles();
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/staff', label: 'Staff accounts' }}
        title="Add a staff member"
        description="They receive a welcome email with a temporary password and choose their own at first sign-in."
      />
      <NewStaffForm
        roles={roles.map((role) => ({ ...role, grantable: canActOnLevel(user, role.level) }))}
      />
    </>
  );
}
