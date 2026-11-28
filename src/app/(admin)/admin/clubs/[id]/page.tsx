import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Users } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatDate } from '@/lib/utils';
import { getClubForStaff } from '@/server/club-service';

import { ClubForm } from '../club-form';

export const metadata: Metadata = { title: 'Club' };

export default async function ClubPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('club.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let club;
  try {
    club = await getClubForStaff(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/clubs', label: 'Clubs' }}
        title={club.name}
        description={`${club.memberships.length} member(s)`}
        actions={
          <ApiAction
            endpoint={`/api/admin/clubs/${club.id}`}
            method="DELETE"
            success="Club deleted"
            redirectTo="/admin/clubs"
            variant="ghost"
            confirm={{
              title: `Delete ${club.name}?`,
              description:
                'The club and its member list are removed. To pause a club instead, switch off "Running this term".',
              confirmLabel: 'Delete club',
              tone: 'danger',
            }}
          >
            Delete
          </ApiAction>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <ClubForm
          clubId={club.id}
          defaults={{
            name: club.name,
            description: club.description,
            meetingDay: club.meetingDay as 'Monday',
            meetingTime: club.meetingTime,
            venue: club.venue ?? '',
            patronName: club.patronName ?? '',
            levels: club.levels,
            capacity: club.capacity,
            isOpen: club.isOpen,
            isActive: club.isActive,
          }}
        />
        <section aria-labelledby="members-heading" className="flex flex-col gap-3">
          <h2 id="members-heading" className="text-title text-fg">
            Members
          </h2>
          {club.memberships.length === 0 ? (
            <Card>
              <EmptyState icon={Users} title="No members yet">
                Students join from the Clubs page in the student portal.
              </EmptyState>
            </Card>
          ) : (
            <Table caption={`Members of ${club.name}`}>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Class</Th>
                  <Th>Joined</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {club.memberships.map((membership) => (
                  <Tr key={membership.student.id}>
                    <Td>
                      {membership.student.firstName} {membership.student.lastName}
                      <span className="text-muted block text-xs">
                        {membership.student.admissionNumber}
                      </span>
                    </Td>
                    <Td className="text-sm">{membership.student.class?.name ?? '—'}</Td>
                    <Td className="text-muted text-sm whitespace-nowrap">
                      {formatDate(membership.joinedAt)}
                    </Td>
                    <Td>
                      <ApiAction
                        endpoint={`/api/admin/clubs/${club.id}/members/${membership.student.id}`}
                        method="DELETE"
                        success="Removed from the club"
                        variant="ghost"
                      >
                        Remove
                      </ApiAction>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </>
  );
}
