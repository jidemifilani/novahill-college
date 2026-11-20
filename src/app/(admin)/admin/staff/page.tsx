import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, UserCog } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { listUsers } from '@/server/user-service';

export const metadata: Metadata = { title: 'Staff accounts' };

export default async function StaffPage() {
  const user = await requireStaffPermission('user.read');
  const people = await listUsers(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Staff accounts"
        description="Who can sign in to the staff area, and with which role."
        actions={
          can(user, 'user.create') && can(user, 'user.assign_roles') ? (
            <Link href="/admin/staff/new" className={buttonClasses('primary', 'sm')}>
              <Plus aria-hidden size={16} strokeWidth={1.75} /> Add staff member
            </Link>
          ) : null
        }
      />
      {people.length === 0 ? (
        <Card>
          <EmptyState icon={UserCog} title="No staff accounts" />
        </Card>
      ) : (
        <Table caption="Staff accounts">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Roles</Th>
              <Th>Status</Th>
              <Th>Last sign-in</Th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <Tr key={person.id}>
                <Td>
                  <Link
                    href={`/admin/staff/${person.id}`}
                    className="text-accent-text font-medium underline-offset-2 hover:underline"
                  >
                    {person.name}
                  </Link>
                  <span className="text-subtle block text-xs">
                    {person.email}
                    {person.jobTitle ? ` · ${person.jobTitle}` : ''}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {person.roles.length ? (
                      person.roles.map((role) => (
                        <Badge key={role} tone="neutral">
                          {role}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-subtle">None</span>
                    )}
                  </div>
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {person.status === 'ACTIVE' ? (
                      <Badge tone="success">Active</Badge>
                    ) : person.status === 'INVITED' ? (
                      <Badge tone="accent">Invited</Badge>
                    ) : (
                      <Badge tone="danger">Suspended</Badge>
                    )}
                    {person.locked ? <Badge tone="warning">Locked out</Badge> : null}
                  </div>
                </Td>
                <Td className="text-muted">
                  {person.lastLoginAt ? formatDateTime(person.lastLoginAt) : 'Never'}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
