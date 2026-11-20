import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can, canActOnLevel } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { listAssignments } from '@/server/academic-service';
import { listAssignableRoles } from '@/server/role-service';
import { getUser } from '@/server/user-service';

import { EditStaffForm, RolesForm, SecurityActions } from '../staff-forms';

export const metadata: Metadata = { title: 'Staff member' };

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('user.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let person;
  try {
    person = await getUser(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const [roles, assignments] = await Promise.all([
    listAssignableRoles(),
    listAssignments({ userId: id }),
  ]);
  const isSelf = person.id === user.id;
  const manage = person.canManage;

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/staff', label: 'Staff accounts' }}
        title={`${person.firstName} ${person.lastName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {person.email}
            {person.status === 'SUSPENDED' ? (
              <Badge tone="danger">Suspended</Badge>
            ) : person.status === 'INVITED' ? (
              <Badge tone="accent">Invited</Badge>
            ) : (
              <Badge tone="success">Active</Badge>
            )}
            {person.locked ? <Badge tone="warning">Locked out</Badge> : null}
            {person.mfaEnabledAt ? (
              <Badge tone="success">Two-factor on</Badge>
            ) : (
              <Badge tone="neutral">Two-factor off</Badge>
            )}
          </span>
        }
        actions={
          <>
            {can(user, 'user.reset_mfa') && manage && !isSelf && person.mfaEnabledAt ? (
              <ApiAction
                endpoint={`/api/admin/users/${person.id}/reset-mfa`}
                success="Two-factor sign-in cleared"
                confirm={{
                  title: 'Clear their two-factor sign-in?',
                  description:
                    'Use this when they have lost their phone and their recovery codes. They will set it up again at their next sign-in. Super Admins are emailed about this.',
                  confirmLabel: 'Clear two-factor',
                }}
              >
                Reset two-factor
              </ApiAction>
            ) : null}
            {can(user, 'user.delete') && manage && !isSelf ? (
              <ApiAction
                endpoint={`/api/admin/users/${person.id}`}
                method="DELETE"
                success="Account archived"
                redirectTo="/admin/staff"
                confirm={{
                  title: 'Archive this account?',
                  description:
                    'They can no longer sign in and their teaching assignments are removed. The audit trail keeps their history.',
                  confirmLabel: 'Archive account',
                }}
              >
                Archive
              </ApiAction>
            ) : null}
          </>
        }
      />
      {!manage ? (
        <InlineAlert tone="info" title="View only" live={false} className="mb-4">
          This account holds a role that outranks yours, so you can view it but not change it.
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card as="section" aria-labelledby="details-heading">
          <h2 id="details-heading" className="text-fg mb-4 text-lg font-semibold">
            Details
          </h2>
          {can(user, 'user.update') && manage ? (
            <EditStaffForm
              userId={person.id}
              isSelf={isSelf}
              defaults={{
                firstName: person.firstName,
                lastName: person.lastName,
                phone: person.phone ?? '',
                jobTitle: person.jobTitle ?? '',
                status: person.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
              }}
            />
          ) : (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-subtle">Job title</dt>
                <dd className="text-fg">{person.jobTitle ?? 'Not set'}</dd>
              </div>
              <div>
                <dt className="text-subtle">Phone</dt>
                <dd className="text-fg">{person.phone ?? 'Not set'}</dd>
              </div>
            </dl>
          )}
        </Card>

        <Card as="section" aria-labelledby="roles-heading">
          <h2 id="roles-heading" className="text-fg mb-4 text-lg font-semibold">
            Roles
          </h2>
          {can(user, 'user.assign_roles') && manage ? (
            <RolesForm
              userId={person.id}
              current={person.roleKeys}
              roles={roles.map((role) => ({ ...role, grantable: canActOnLevel(user, role.level) }))}
            />
          ) : (
            <div className="flex flex-wrap gap-1">
              {person.roles.map((entry) => (
                <Badge key={entry.role.key} tone="neutral">
                  {entry.role.name}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        <Card as="section" aria-labelledby="security-heading">
          <h2 id="security-heading" className="text-fg mb-4 text-lg font-semibold">
            Sign-in and security
          </h2>
          <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-subtle">Last sign-in</dt>
              <dd className="text-fg">
                {person.lastLoginAt ? formatDateTime(person.lastLoginAt) : 'Never'}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Open sessions</dt>
              <dd className="text-fg tabular-nums">{person.activeSessions}</dd>
            </div>
            <div>
              <dt className="text-subtle">Failed attempts</dt>
              <dd className="text-fg tabular-nums">{person.failedLoginCount}</dd>
            </div>
          </dl>
          {manage ? (
            <SecurityActions
              userId={person.id}
              locked={person.locked}
              canReset={can(user, 'user.reset_password') && !isSelf}
              canRevoke={can(user, 'user.revoke_sessions')}
              canUnlock={can(user, 'user.unlock')}
            />
          ) : null}
        </Card>

        <Card as="section" aria-labelledby="teaching-heading">
          <h2 id="teaching-heading" className="text-fg mb-4 text-lg font-semibold">
            Teaching assignments
          </h2>
          {assignments.length === 0 ? (
            <p className="text-muted text-sm">
              None. Assign subjects under Classes &amp; subjects.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {assignments.map((assignment) => (
                <li key={assignment.id}>
                  <Badge tone="neutral">
                    {assignment.subject.name} · {assignment.class.name}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
