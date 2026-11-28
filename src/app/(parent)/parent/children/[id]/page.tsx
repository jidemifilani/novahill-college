import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BellRing, CalendarRange, FileText, Pin, UserCheck, Wallet } from 'lucide-react';

import { IntentLink } from '@/components/site/intent-link';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { requireParentOfPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatDate, paragraphs } from '@/lib/utils';
import { listAnnouncementsForStudent } from '@/server/announcement-service';
import { listChildrenForParent } from '@/server/parent-service';
import { AttendanceSummary } from '@/components/teaching/attendance-summary';
import { HomeworkList } from '@/components/teaching/homework-list';
import { TERM_LABEL } from '@/lib/labels';
import { getCurrentTerm } from '@/server/academic-service';
import { attendanceSummary } from '@/server/attendance-service';
import { listHomeworkForClass } from '@/server/homework-service';
import { listPublishedTermsForStudent } from '@/server/result-service';

export const metadata: Metadata = { title: 'Child overview' };

/**
 * One child, as their parent sees them. The child must be linked to the
 * signed-in parent; anything else returns to the parent home.
 */
export default async function ChildPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const guardian = await requireParentOfPage(id);
  const child = (await listChildrenForParent(guardian)).find((entry) => entry.id === id);
  if (!child) notFound();

  const [terms, notices, homework, current] = await Promise.all([
    listPublishedTermsForStudent(child.id),
    listAnnouncementsForStudent(child.classId, 10),
    listHomeworkForClass(child.classId),
    getCurrentTerm(),
  ]);
  const attendance = current
    ? await attendanceSummary(child.id, current.startsOn, current.endsOn)
    : null;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <Link
          href="/parent"
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> My children
        </Link>
        <Eyebrow>{child.class?.name ?? 'No class yet'}</Eyebrow>
        <h1 className="text-headline text-fg">
          {child.firstName} {child.lastName}
        </h1>
        <p className="text-muted">Admission number {child.admissionNumber}</p>
        <nav aria-label={`${child.firstName}'s pages`} className="flex flex-wrap gap-2">
          <IntentLink
            href={`/parent/children/${child.id}/fees`}
            className="glass press text-fg inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold"
          >
            <Wallet aria-hidden size={16} strokeWidth={1.75} /> Fees and receipts
          </IntentLink>
          <IntentLink
            href={`/parent/children/${child.id}/timetable`}
            className="glass press text-fg inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold"
          >
            <CalendarRange aria-hidden size={16} strokeWidth={1.75} /> Timetable
          </IntentLink>
          <IntentLink
            href={`/parent/children/${child.id}/pickup`}
            className="glass press text-fg inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold"
          >
            <UserCheck aria-hidden size={16} strokeWidth={1.75} /> Pickup list
          </IntentLink>
        </nav>
      </div>

      {attendance && current ? (
        <AttendanceSummary
          summary={attendance}
          termLabel={`${TERM_LABEL[current.name]} ${current.session.name}`}
        />
      ) : null}

      <section aria-labelledby="homework-heading" className="flex flex-col gap-4">
        <h2 id="homework-heading" className="text-title text-fg">
          Homework
        </h2>
        <HomeworkList items={homework} empty={`Nothing is due for ${child.firstName} right now.`} />
      </section>

      <section aria-labelledby="reports-heading" className="flex flex-col gap-4">
        <h2 id="reports-heading" className="text-title text-fg">
          Report cards
        </h2>
        {terms.length === 0 ? (
          <Card>
            <EmptyState icon={FileText} title="No published report cards yet">
              Report cards appear here when the school publishes each term&apos;s results. We will
              also send you a message.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {terms.map((term, index) => (
              <li key={term.termId}>
                <IntentLink
                  href={`/parent/results/${child.id}/${term.termId}`}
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
                    <p className="text-muted text-sm">Published {formatDate(term.publishedAt)}</p>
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
              School and class notices for {child.firstName} appear here.
            </EmptyState>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {notices.map((notice) => (
              <li key={notice.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {notice.pinned ? (
                      <Badge tone="gold">
                        <Pin aria-hidden size={12} strokeWidth={1.75} /> Pinned
                      </Badge>
                    ) : null}
                    <Badge tone="neutral">{notice.class?.name ?? 'Whole school'}</Badge>
                    <span className="text-subtle text-xs">{formatDate(notice.publishedAt)}</span>
                  </div>
                  <h3 className="text-fg font-semibold">{notice.title}</h3>
                  {paragraphs(notice.body).map((text, index) => (
                    <p key={index} className="text-muted max-w-prose text-sm">
                      {text}
                    </p>
                  ))}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
