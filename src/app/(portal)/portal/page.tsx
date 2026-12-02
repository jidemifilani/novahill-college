import type { Metadata } from 'next';
import { ArrowRight, BellRing, FileText, Pin } from 'lucide-react';

import { InstallCard } from '@/components/site/install-card';
import { IntentLink } from '@/components/site/intent-link';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { APP_AREAS, appName } from '@/lib/app-areas';
import { requireStudentPage } from '@/lib/auth/guards';
import { TERM_LABEL } from '@/lib/labels';
import { formatDate, paragraphs } from '@/lib/utils';
import { getCurrentTerm } from '@/server/academic-service';
import { listAnnouncementsForStudent } from '@/server/announcement-service';
import { AttendanceSummary } from '@/components/teaching/attendance-summary';
import { attendanceSummary } from '@/server/attendance-service';
import { listPublishedTermsForStudent } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Student portal', robots: { index: false } };

export default async function PortalHome() {
  const student = await requireStudentPage();
  const [terms, notices, current, school] = await Promise.all([
    listPublishedTermsForStudent(student.id),
    listAnnouncementsForStudent(student.classId),
    getCurrentTerm(),
    getSchoolProfile(),
  ]);
  const attendance = current
    ? await attendanceSummary(student.id, current.startsOn, current.endsOn)
    : null;

  return (
    <div className="flex flex-col gap-10">
      <div className="rise-in flex flex-col gap-3">
        <Eyebrow>
          {current ? `${TERM_LABEL[current.name]}, ${current.session.name}` : 'Student portal'}
        </Eyebrow>
        <h1 className="text-headline text-fg">Hello, {student.firstName}</h1>
        <p className="text-muted">
          {student.className ?? 'No class assigned yet'} · Admission number{' '}
          <span className="text-fg font-medium">{student.admissionNumber}</span>
        </p>
      </div>

      <nav aria-label="Portal pages" className="flex flex-wrap gap-2">
        {[
          ['/portal/timetable', 'My timetable'],
          ['/portal/homework', 'Homework'],
          ['/portal/clubs', 'Clubs'],
        ].map(([href, label]) => (
          <IntentLink
            key={href}
            href={href!}
            className="glass press text-fg inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold"
          >
            {label}
          </IntentLink>
        ))}
      </nav>

      {attendance && current ? (
        <AttendanceSummary
          summary={attendance}
          termLabel={`${TERM_LABEL[current.name]} ${current.session.name}`}
        />
      ) : null}

      <section aria-labelledby="results-heading" className="flex flex-col gap-4">
        <h2 id="results-heading" className="text-title text-fg">
          Report cards
        </h2>
        {terms.length === 0 ? (
          <Card>
            <EmptyState icon={FileText} title="No published results yet">
              Your report card appears here as soon as the school publishes the term&apos;s results,
              usually on the last day of term.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {terms.map((term, index) => (
              <li key={term.termId}>
                <IntentLink
                  href={`/portal/results/${term.termId}`}
                  className="group focus-visible:ring-accent block h-full rounded-lg outline-none focus-visible:ring-2"
                >
                  <Card
                    holo={index === 0}
                    className="press group-hover:border-line-strong flex h-full flex-col gap-2 transition-colors"
                  >
                    {index === 0 ? (
                      <Badge tone="gold" className="self-start">
                        Latest
                      </Badge>
                    ) : null}
                    <p className="text-fg font-semibold">{term.label}</p>
                    <p className="text-subtle text-sm">Published {formatDate(term.publishedAt)}</p>
                    <span className="text-accent-text mt-auto inline-flex items-center gap-1 text-sm font-semibold">
                      Open report <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                    </span>
                  </Card>
                </IntentLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="notices-heading" className="flex flex-col gap-4">
        <h2 id="notices-heading" className="text-title text-fg">
          Notices
        </h2>
        {notices.length === 0 ? (
          <Card>
            <EmptyState icon={BellRing} title="No notices right now">
              Messages from your teachers and the school office will appear here.
            </EmptyState>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {notices.map((notice) => (
              <li key={notice.id}>
                <Card as="article" className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {notice.pinned ? (
                      <Badge tone="gold">
                        <Pin aria-hidden size={12} strokeWidth={1.75} /> Pinned
                      </Badge>
                    ) : null}
                    <Badge tone="neutral">
                      {notice.class ? notice.class.name : 'Whole school'}
                    </Badge>
                    <span className="text-subtle text-sm">{formatDate(notice.publishedAt)}</span>
                  </div>
                  <h3 className="text-fg font-semibold">{notice.title}</h3>
                  <div className="prose-school text-muted max-w-prose text-[0.9375rem]">
                    {paragraphs(notice.body).map((text, index) => (
                      <p key={index}>{text}</p>
                    ))}
                  </div>
                  {notice.author ? (
                    <p className="text-subtle text-sm">
                      {notice.author.firstName} {notice.author.lastName}
                      {notice.author.jobTitle ? `, ${notice.author.jobTitle}` : ''}
                    </p>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      <InstallCard name={appName(school.shortName, 'students')} page={APP_AREAS.students.page} />
    </div>
  );
}
