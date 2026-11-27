import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { ForbiddenError, NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { db } from '@/lib/db';
import { isUuid } from '@/lib/ids';
import { CLASS_LEVEL_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDate, paragraphs } from '@/lib/utils';
import { getLessonNote } from '@/server/lesson-note-service';

import { LessonNoteForm, ReviewForm } from '../lesson-note-forms';

export const metadata: Metadata = { title: 'Lesson note' };

const nextMonday = () => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7 || 7));
  return date.toISOString().slice(0, 10);
};

/** "new" starts a note; an id opens one to edit (author) or review (head of department). */
export default async function LessonNotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyStaffPermission('lesson_note.write', 'lesson_note.review');
  const actor = actorFromUser(user);
  const { id } = await params;

  const subjects = (
    can(user, 'result.enter_any')
      ? await db.subject.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } })
      : (
          await db.teachingAssignment.findMany({
            where: { userId: user.id },
            distinct: ['subjectId'],
            include: { subject: { select: { id: true, name: true } } },
          })
        ).map((assignment) => assignment.subject)
  ).sort((a, b) => a.name.localeCompare(b.name));

  if (id === 'new') {
    if (!can(user, 'lesson_note.write')) redirect('/admin/lesson-notes');
    return (
      <>
        <AdminPageHeader
          back={{ href: '/admin/lesson-notes', label: 'Lesson notes' }}
          title="New lesson note"
        />
        {subjects.length === 0 ? (
          <InlineAlert tone="info" title="No subjects assigned" live={false}>
            Ask the exams office to assign you to a class and subject first.
          </InlineAlert>
        ) : (
          <Card>
            <LessonNoteForm
              subjects={subjects}
              defaults={{
                subjectId: subjects[0]?.id ?? '',
                classLevel: 'JSS1',
                weekStarting: nextMonday(),
                topic: '',
                objectives: '',
                content: '',
                resources: '',
              }}
            />
          </Card>
        )}
      </>
    );
  }

  if (!isUuid(id)) notFound();
  let note;
  try {
    note = await getLessonNote(actor, id);
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) notFound();
    throw error;
  }
  const isAuthor = note.teacherId === user.id;
  const editable = isAuthor && (note.status === 'DRAFT' || note.status === 'RETURNED');
  const reviewable = !isAuthor && can(user, 'lesson_note.review') && note.status === 'SUBMITTED';

  return (
    <>
      <AdminPageHeader
        back={{
          href: reviewable ? '/admin/lesson-notes?tab=review' : '/admin/lesson-notes',
          label: 'Lesson notes',
        }}
        title={note.topic}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {note.subject.name} · {CLASS_LEVEL_LABEL[note.classLevel]} · week of{' '}
            {formatDate(note.weekStarting)} · {note.teacherName}
            <Badge
              tone={
                note.status === 'APPROVED'
                  ? 'success'
                  : note.status === 'RETURNED'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {note.status.toLowerCase()}
            </Badge>
          </span>
        }
      />
      {note.reviewComment ? (
        <InlineAlert
          tone={note.status === 'RETURNED' ? 'warning' : 'info'}
          title="Reviewer's comment"
          live={false}
          className="mb-4"
        >
          {note.reviewComment}
        </InlineAlert>
      ) : null}
      {editable ? (
        <Card>
          <LessonNoteForm
            noteId={note.id}
            subjects={
              subjects.some((subject) => subject.id === note.subjectId)
                ? subjects
                : [...subjects, { id: note.subjectId, name: note.subject.name }]
            }
            defaults={{
              subjectId: note.subjectId,
              classLevel: note.classLevel,
              weekStarting: note.weekStarting.toISOString().slice(0, 10),
              topic: note.topic,
              objectives: note.objectives,
              content: note.content,
              resources: note.resources ?? '',
            }}
          />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Card as="article" className="flex flex-col gap-4">
            <section>
              <h2 className="text-fg mb-1 font-semibold">Objectives</h2>
              {paragraphs(note.objectives).map((text, index) => (
                <p key={index} className="text-muted">
                  {text}
                </p>
              ))}
            </section>
            <section>
              <h2 className="text-fg mb-1 font-semibold">Lesson content</h2>
              <div className="text-fg flex flex-col gap-2 leading-relaxed">
                {paragraphs(note.content).map((text, index) => (
                  <p key={index} className="whitespace-pre-line">
                    {text}
                  </p>
                ))}
              </div>
            </section>
            {note.resources ? (
              <section>
                <h2 className="text-fg mb-1 font-semibold">Teaching aids</h2>
                <p className="text-muted">{note.resources}</p>
              </section>
            ) : null}
          </Card>
          {reviewable ? (
            <Card className="flex flex-col gap-3 self-start">
              <h2 className="text-fg text-lg font-semibold">Review</h2>
              <ReviewForm noteId={note.id} />
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
