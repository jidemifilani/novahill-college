import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpenText, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { CLASS_LEVEL_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { cn, formatDate } from '@/lib/utils';
import { listMyLessonNotes, reviewQueue } from '@/server/lesson-note-service';

export const metadata: Metadata = { title: 'Lesson notes' };

const STATUS = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUBMITTED: { label: 'Waiting for review', tone: 'accent' },
  APPROVED: { label: 'Approved', tone: 'success' },
  RETURNED: { label: 'Returned', tone: 'warning' },
} as const;

/** Recommendation 40: weekly notes, written by teachers and approved by heads of department. */
export default async function LessonNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireAnyStaffPermission('lesson_note.write', 'lesson_note.review');
  const actor = actorFromUser(user);
  const canWrite = can(user, 'lesson_note.write');
  const canReview = can(user, 'lesson_note.review');
  const { tab } = await searchParams;
  const showing = canReview && (tab === 'review' || !canWrite) ? 'review' : 'mine';
  const [mine, queue] = await Promise.all([
    canWrite ? listMyLessonNotes(actor) : [],
    canReview ? reviewQueue(actor) : [],
  ]);

  const tabLink = (value: 'mine' | 'review', label: string, count?: number) => (
    <Link
      href={`/admin/lesson-notes?tab=${value}`}
      aria-current={showing === value ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm',
        showing === value ? 'bg-accent-soft text-fg font-semibold' : 'text-muted hover:text-fg',
      )}
    >
      {label}
      {count ? <Badge tone="accent">{count}</Badge> : null}
    </Link>
  );

  const list = showing === 'review' ? queue : mine;

  return (
    <>
      <AdminPageHeader
        title="Lesson notes"
        description="Write each week's notes, send them for review, and see comments from your head of department."
        actions={
          canWrite ? (
            <Link href="/admin/lesson-notes/new" className={buttonClasses('primary', 'sm')}>
              <Plus aria-hidden size={16} strokeWidth={1.75} /> New lesson note
            </Link>
          ) : null
        }
      />
      {canWrite && canReview ? (
        <nav aria-label="Lesson note lists" className="mb-4 flex flex-wrap gap-1">
          {tabLink('mine', 'My notes')}
          {tabLink('review', 'Waiting for my review', queue.length)}
        </nav>
      ) : null}
      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpenText}
            title={showing === 'review' ? 'Nothing to review' : 'No lesson notes yet'}
          >
            {showing === 'review'
              ? 'Notes your teachers submit appear here, oldest first.'
              : 'Write your first note for the coming week. You can save a draft and finish it later.'}
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((note) => (
            <li key={note.id}>
              <Link
                href={`/admin/lesson-notes/${note.id}`}
                className="group focus-visible:ring-accent block rounded-lg outline-none focus-visible:ring-2"
              >
                <Card className="press group-hover:border-line-strong flex flex-wrap items-center justify-between gap-3 transition-colors">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-fg font-semibold">{note.topic}</span>
                    <span className="text-muted text-sm">
                      {note.subject.name} · {CLASS_LEVEL_LABEL[note.classLevel]} · week of{' '}
                      {formatDate(note.weekStarting)}
                      {'teacherName' in note ? ` · ${note.teacherName}` : ''}
                    </span>
                  </div>
                  <Badge tone={STATUS[note.status].tone}>{STATUS[note.status].label}</Badge>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
