import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, MapPin, Users } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { requireStudentPage } from '@/lib/auth/guards';
import { clubsForStudent } from '@/server/club-service';

export const metadata: Metadata = { title: 'Clubs', robots: { index: false } };

export default async function PortalClubsPage() {
  const student = await requireStudentPage();
  const { clubs, joinedCount, max } = await clubsForStudent(student);
  const atLimit = joinedCount >= max;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/portal"
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Back to overview
        </Link>
        <Eyebrow>Clubs and societies</Eyebrow>
        <h1 className="text-headline text-fg">Join a club</h1>
        <p className="text-muted max-w-2xl">
          You can be in up to {max} clubs. You are in {joinedCount}
          {atLimit ? '; leave one to join another.' : '.'}
        </p>
      </div>
      {clubs.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No clubs open to your class yet">
            Clubs appear here when the school opens sign-up for the term.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {clubs.map((club) => (
            <li key={club.id}>
              <Card
                as="article"
                className="flex h-full flex-col gap-3"
                aria-labelledby={`club-${club.id}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={`club-${club.id}`} className="text-fg text-lg font-semibold">
                    {club.name}
                  </h2>
                  {club.joined ? <Badge tone="success">You are a member</Badge> : null}
                  {!club.joined && club.full ? <Badge tone="warning">Full</Badge> : null}
                  {!club.joined && !club.isOpen ? (
                    <Badge tone="neutral">Sign-up closed</Badge>
                  ) : null}
                </div>
                <p className="text-muted flex-1">{club.description}</p>
                <ul className="text-muted flex flex-col gap-1 text-sm">
                  <li className="inline-flex items-center gap-2">
                    <CalendarDays aria-hidden size={16} strokeWidth={1.75} /> {club.meetingDay}s,{' '}
                    {club.meetingTime}
                  </li>
                  {club.venue ? (
                    <li className="inline-flex items-center gap-2">
                      <MapPin aria-hidden size={16} strokeWidth={1.75} /> {club.venue}
                    </li>
                  ) : null}
                  <li className="inline-flex items-center gap-2">
                    <Users aria-hidden size={16} strokeWidth={1.75} /> {club.members}
                    {club.capacity ? ` of ${club.capacity}` : ''} members
                    {club.patronName ? ` · Patron: ${club.patronName}` : ''}
                  </li>
                </ul>
                <div>
                  {club.joined ? (
                    <ApiAction
                      endpoint={`/api/portal/clubs/${club.id}`}
                      method="DELETE"
                      success={`You left ${club.name}`}
                      variant="ghost"
                      confirm={{
                        title: `Leave ${club.name}?`,
                        description: 'You can join again later if there is space.',
                        confirmLabel: 'Leave club',
                      }}
                    >
                      Leave
                    </ApiAction>
                  ) : club.isOpen && !club.full && !atLimit ? (
                    <ApiAction
                      endpoint={`/api/portal/clubs/${club.id}`}
                      success={`Welcome to ${club.name}`}
                      variant="primary"
                    >
                      Join
                    </ApiAction>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
