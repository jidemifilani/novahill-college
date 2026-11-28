import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, Users } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CLASS_LEVEL_LABEL } from '@/lib/labels';
import { listClubsForStaff } from '@/server/club-service';

export const metadata: Metadata = { title: 'Clubs' };

export default async function ClubsAdminPage() {
  const user = await requireStaffPermission('club.manage');
  const clubs = await listClubsForStaff(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Clubs and societies"
        description="Students join from the student portal (up to three clubs each). Member lists update as they sign up."
        actions={
          <Link href="/admin/clubs/new" className={buttonClasses('primary', 'sm')}>
            <Plus aria-hidden size={16} strokeWidth={1.75} /> New club
          </Link>
        }
      />
      {clubs.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No clubs yet">
            Add the school&apos;s clubs and societies; students then join them from the portal.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Clubs">
          <thead>
            <tr>
              <Th>Club</Th>
              <Th>Meets</Th>
              <Th>Open to</Th>
              <Th>Members</Th>
              <Th>Sign-up</Th>
            </tr>
          </thead>
          <tbody>
            {clubs.map((club) => (
              <Tr key={club.id}>
                <Td>
                  <Link
                    href={`/admin/clubs/${club.id}`}
                    className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                  >
                    {club.name}
                  </Link>
                  {club.patronName ? (
                    <span className="text-muted block text-xs">Patron: {club.patronName}</span>
                  ) : null}
                </Td>
                <Td className="text-muted text-sm">
                  {club.meetingDay}, {club.meetingTime}
                </Td>
                <Td className="text-muted text-sm">
                  {club.levels.length === 0
                    ? 'Everyone'
                    : club.levels.map((level) => CLASS_LEVEL_LABEL[level]).join(', ')}
                </Td>
                <Td className="tabular-nums">
                  {club._count.memberships}
                  {club.capacity ? ` of ${club.capacity}` : ''}
                </Td>
                <Td>
                  {!club.isActive ? (
                    <Badge tone="neutral">Not running</Badge>
                  ) : club.isOpen ? (
                    <Badge tone="success">Open</Badge>
                  ) : (
                    <Badge tone="warning">Closed</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
