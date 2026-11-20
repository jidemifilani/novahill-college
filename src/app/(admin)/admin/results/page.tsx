import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, FileSpreadsheet, Lock } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { TERM_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { db } from '@/lib/db';
import { listAssignments, listClasses, listSubjects, listTerms } from '@/server/academic-service';

export const metadata: Metadata = { title: 'Results' };

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ termId?: string }>;
}) {
  const user = await requireAnyStaffPermission('result.read', 'result.enter', 'result.enter_any');
  const params = await searchParams;
  const terms = await listTerms();
  const term =
    terms.find((item) => item.id === (isUuid(params.termId) ? params.termId : undefined)) ??
    terms.find((item) => item.isCurrent) ??
    terms[0];
  const seesAll = can(user, 'result.read') || can(user, 'result.enter_any');

  if (!term) {
    return (
      <>
        <AdminPageHeader title="Results" />
        <Card>
          <EmptyState icon={FileSpreadsheet} title="No terms yet">
            Create an academic session and its terms under Classes &amp; subjects first.
          </EmptyState>
        </Card>
      </>
    );
  }

  const [classes, subjects, assignments, published] = await Promise.all([
    seesAll ? listClasses() : Promise.resolve([]),
    seesAll ? listSubjects() : Promise.resolve([]),
    listAssignments({ userId: user.id }),
    db.resultPublication.findMany({ where: { termId: term.id }, select: { classId: true } }),
  ]);
  const publishedClasses = new Set(published.map((row) => row.classId));
  const sheetHref = (classId: string, subjectId: string) =>
    `/admin/results/sheet?classId=${classId}&subjectId=${subjectId}&termId=${term.id}`;

  return (
    <>
      <AdminPageHeader
        title="Results"
        description="Open a score sheet to enter tests and exam scores. Students see a term's results once they are published for their class."
      />
      <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
        <label htmlFor="term-picker" className="text-muted text-sm font-medium">
          Term
        </label>
        <select
          id="term-picker"
          name="termId"
          defaultValue={term.id}
          className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3 text-sm"
        >
          {terms.map((item) => (
            <option key={item.id} value={item.id}>
              {TERM_LABEL[item.name]}, {item.session.name}
              {item.isCurrent ? ' (current)' : ''}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClasses('secondary', 'md')}>
          Show
        </button>
      </form>

      {assignments.length > 0 ? (
        <section aria-labelledby="mine-heading" className="mb-8">
          <h2 id="mine-heading" className="text-title text-fg mb-4">
            My subjects
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {assignments.map((assignment) => (
              <li key={assignment.id}>
                <Link
                  href={sheetHref(assignment.class.id, assignment.subject.id)}
                  className={buttonClasses('secondary', 'md', 'w-full justify-between py-3')}
                >
                  <span className="flex min-w-0 flex-col items-start leading-tight">
                    <span className="truncate">{assignment.subject.name}</span>
                    <span className="text-subtle truncate text-xs font-normal">
                      {assignment.class.name}
                    </span>
                  </span>
                  {publishedClasses.has(assignment.class.id) ? (
                    <Lock aria-label="Published and locked" size={16} strokeWidth={1.75} />
                  ) : (
                    <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : !seesAll ? (
        <Card>
          <EmptyState icon={FileSpreadsheet} title="No subjects assigned to you">
            Ask the exams officer to assign you to the classes and subjects you teach.
          </EmptyState>
        </Card>
      ) : null}

      {seesAll ? (
        <section aria-labelledby="classes-heading">
          <h2 id="classes-heading" className="text-title text-fg mb-4">
            All classes
          </h2>
          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {classes.map((schoolClass) => {
              const offered = subjects.filter(
                (subject) =>
                  subject.levels.includes(schoolClass.level) &&
                  (subject.streams.length === 0 || subject.streams.includes(schoolClass.stream)),
              );
              return (
                <Card key={schoolClass.id} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-fg font-semibold">{schoolClass.name}</h3>
                    {publishedClasses.has(schoolClass.id) ? (
                      <Badge tone="success">Published</Badge>
                    ) : (
                      <Badge tone="neutral">Not published</Badge>
                    )}
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {offered.map((subject) => (
                      <li key={subject.id}>
                        <Link
                          href={sheetHref(schoolClass.id, subject.id)}
                          className="bg-glass-strong text-fg hover:bg-accent-soft inline-flex min-h-9 items-center rounded-md px-2.5 text-xs font-medium"
                        >
                          {subject.code}
                          <span className="sr-only"> {subject.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {can(user, 'result.read') ? (
                    <Link
                      href={`/admin/results/class?classId=${schoolClass.id}&termId=${term.id}`}
                      className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
                    >
                      Broadsheet and publishing{' '}
                      <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                    </Link>
                  ) : null}
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}
    </>
  );
}
