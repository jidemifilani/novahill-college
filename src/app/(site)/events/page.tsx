import type { Metadata } from 'next';
import { CalendarDays, History } from 'lucide-react';

import { EventRow } from '@/components/site/blocks';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { pastEvents, upcomingEvents } from '@/server/content-service';
import { getCurrentTerm } from '@/server/academic-service';
import { TERM_LABEL } from '@/lib/labels';
import { formatDateLong } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'School calendar',
  description: 'Term dates, sports, parents’ meetings and admissions events.',
};

export default async function EventsPage() {
  const [upcoming, past, term] = await Promise.all([
    upcomingEvents(30),
    pastEvents(6),
    getCurrentTerm(),
  ]);

  return (
    <Section className="pt-14 sm:pt-20">
      <div className="rise-in mb-10 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div className="flex flex-col gap-4">
          <Eyebrow>Calendar</Eyebrow>
          <h1 className="text-headline text-fg">Dates for the school year</h1>
          <p className="text-muted text-lg">
            Everything families need to plan around, from resumption to the carol service.
          </p>
        </div>
        {term ? (
          <Card holo className="flex flex-col gap-1">
            <p className="text-subtle text-sm">Current term</p>
            <p className="text-fg text-lg font-semibold">
              {TERM_LABEL[term.name]}, {term.session.name}
            </p>
            <p className="text-muted text-sm">
              {formatDateLong(term.startsOn)} to {formatDateLong(term.endsOn)}
            </p>
          </Card>
        ) : null}
      </div>

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="text-title text-fg mb-4">
          Coming up
        </h2>
        {upcoming.length === 0 ? (
          <Card>
            <EmptyState icon={CalendarDays} title="Nothing scheduled yet">
              Dates for next term are published before the holiday begins.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {upcoming.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 ? (
        <section aria-labelledby="past-heading" className="mt-16">
          <h2 id="past-heading" className="text-title text-fg mb-4 flex items-center gap-2">
            <History aria-hidden size={20} strokeWidth={1.75} className="text-subtle" /> Recently
          </h2>
          <ul className="grid gap-3 opacity-80 lg:grid-cols-2">
            {past.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        </section>
      ) : null}
    </Section>
  );
}
