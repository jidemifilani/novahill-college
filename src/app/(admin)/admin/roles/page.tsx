import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/page-header';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { ALL_PERMISSION_KEYS } from '@/lib/rbac/permissions';
import { can } from '@/lib/rbac/guard';
import { listRoles } from '@/server/role-service';

import { NewRoleDialog } from './role-forms';

export const metadata: Metadata = { title: 'Roles' };

export default async function RolesPage() {
  const user = await requireStaffPermission('role.read');
  const roles = await listRoles(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Roles"
        description={`Each role is a set of the ${ALL_PERMISSION_KEYS.length} permissions. A lower level means more authority: nobody can grant a role that outranks their own.`}
        actions={
          can(user, 'role.create') ? (
            <NewRoleDialog actorLevel={user.isSuperAdmin ? 0 : user.level} />
          ) : null
        }
      />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((role) => (
          <li key={role.id}>
            <Card holo={role.level === 0} className="flex h-full flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-fg text-lg font-semibold">
                  <Link
                    href={`/admin/roles/${role.id}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {role.name}
                  </Link>
                </h2>
                <Badge tone={role.isSystem ? 'neutral' : 'accent'}>
                  {role.isSystem ? 'Built-in' : 'Custom'}
                </Badge>
              </div>
              {role.description ? <p className="text-muted text-sm">{role.description}</p> : null}
              <dl className="mt-auto grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-subtle">Level</dt>
                  <dd className="text-fg font-semibold tabular-nums">{role.level}</dd>
                </div>
                <div>
                  <dt className="text-subtle">Permissions</dt>
                  <dd className="text-fg font-semibold tabular-nums">
                    {role.key === 'super_admin' ? 'All' : role.permissions.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-subtle">People</dt>
                  <dd className="text-fg font-semibold tabular-nums">{role.userCount}</dd>
                </div>
              </dl>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
