import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { ALL_PERMISSION_KEYS, SUPER_ADMIN_ROLE_KEY } from '@/lib/rbac/permissions';
import { can, canActOnLevel } from '@/lib/rbac/guard';
import { listRoles } from '@/server/role-service';

import { PermissionMatrix, RolePermissionsEditor } from '../role-forms';

export const metadata: Metadata = { title: 'Role' };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('role.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const role = (await listRoles(actorFromUser(user))).find((item) => item.id === id);
  if (!role) notFound();

  const isSuper = role.key === SUPER_ADMIN_ROLE_KEY;
  const editable = can(user, 'role.update') && !isSuper && canActOnLevel(user, role.level);
  const grantable = ALL_PERMISSION_KEYS.filter((key) => can(user, key));

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/roles', label: 'All roles' }}
        title={role.name}
        description={`${role.description ?? ''} Level ${role.level}. ${role.userCount} staff member(s) hold this role.`}
        actions={
          can(user, 'role.delete') && !role.isSystem && canActOnLevel(user, role.level) ? (
            <ApiAction
              endpoint={`/api/admin/roles/${role.id}`}
              method="DELETE"
              success="Role deleted"
              redirectTo="/admin/roles"
              confirm={{
                title: `Delete “${role.name}”?`,
                description: 'Only roles that nobody holds can be deleted.',
                confirmLabel: 'Delete role',
              }}
            >
              Delete role
            </ApiAction>
          ) : null
        }
      />
      {isSuper ? (
        <InlineAlert tone="info" title="Super Admin holds every permission" live={false}>
          This role cannot be edited, so there is always someone who can repair access.
        </InlineAlert>
      ) : editable ? (
        <RolePermissionsEditor roleId={role.id} current={role.permissions} grantable={grantable} />
      ) : (
        <>
          <InlineAlert tone="info" title="View only" live={false} className="mb-4">
            {can(user, 'role.update')
              ? 'This role outranks yours, so you cannot change it.'
              : 'Your role can view role definitions but not change them.'}
          </InlineAlert>
          <PermissionMatrix value={role.permissions} grantable={[]} readOnly />
        </>
      )}
    </>
  );
}
