import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ExportLink } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { db } from '@/lib/db';
import { ordinal } from '@/lib/grading';
import { isUuid } from '@/lib/ids';
import { TERM_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { cn } from '@/lib/utils';
import { getClassBroadsheet, getClassProgress } from '@/server/result-service';

import { PublishToggle } from './publish-toggle';

export const metadata: Metadata = { title: 'Class results' };

export default async function ClassResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; termId?: string }>;
}) {
  const user = await requireStaffPermission('result.read');
  const { classId, termId } = await searchParams;
  if (!isUuid(classId) || !isUuid(termId)) notFound();

  const [schoolClass, term] = await Promise.all([
    db.schoolClass.findUnique({ where: { id: classId }, select: { name: true } }),
    db.term.findUnique({ where: { id: termId }, include: { session: { select: { name: true } } } }),
  ]);
  if (!schoolClass || !term) notFound();

  const [progress, sheet] = await Promise.all([
    getClassProgress(actorFromUser(user), classId, termId),
    getClassBroadsheet(classId, termId),
  ]);
  const incomplete = progress.subjects.reduce(
    (sum, subject) => sum + Math.max(0, progress.students - subject.complete),
    0,
  );

  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/results?termId=${termId}`, label: 'All score sheets' }}
        title={schoolClass.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {TERM_LABEL[term.name]}, {term.session.name} · {progress.students} students
            {progress.published ? (
              <Badge tone="success">Published</Badge>
            ) : (
              <Badge tone="neutral">Not published</Badge>
            )}
          </span>
        }
        actions={
          <>
            <Link
              href={`/admin/results/remarks?classId=${classId}&termId=${termId}`}
              className={buttonClasses('secondary', 'sm')}
            >
              Remarks and ratings
            </Link>
            {can(user, 'result.export') ? (
              <ExportLink
                href={`/api/admin/results/export?classId=${classId}&termId=${termId}`}
                label="Broadsheet CSV"
              />
            ) : null}
            {can(user, 'result.publish') ? (
              <PublishToggle
                classId={classId}
                termId={termId}
                published={progress.published}
                incomplete={incomplete}
              />
            ) : null}
          </>
        }
      />

      <Card as="section" aria-labelledby="progress-heading" className="mb-4">
        <h2 id="progress-heading" className="text-fg mb-4 text-lg font-semibold">
          Score entry progress
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {progress.subjects.map((subject) => {
            const done = progress.students > 0 && subject.complete >= progress.students;
            return (
              <li key={subject.id}>
                <Link
                  href={`/admin/results/sheet?classId=${classId}&subjectId=${subject.id}&termId=${termId}`}
                  className="bg-glass-strong hover:bg-accent-soft flex flex-col gap-1.5 rounded-md p-3"
                >
                  <span className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-fg font-medium">{subject.name}</span>
                    <span className={cn('tabular-nums', done ? 'text-success' : 'text-muted')}>
                      {subject.complete}/{progress.students}
                    </span>
                  </span>
                  <span className="bg-canvas block h-1.5 overflow-hidden rounded-full" aria-hidden>
                    <span
                      className={cn('block h-full rounded-full', done ? 'bg-success' : 'bg-chart')}
                      style={{
                        width: `${progress.students ? (subject.complete / progress.students) * 100 : 0}%`,
                      }}
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>

      <section aria-labelledby="broadsheet-heading">
        <h2 id="broadsheet-heading" className="text-fg mb-3 text-lg font-semibold">
          Broadsheet
        </h2>
        <div className="glass overflow-x-auto rounded-lg">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">
              Total score per subject for every student, with average and class position
            </caption>
            <thead>
              <tr className="border-line border-b">
                <th
                  scope="col"
                  className="text-subtle sticky left-0 px-4 py-3 text-xs font-semibold uppercase"
                >
                  Student
                </th>
                {sheet.subjects.map((subject) => (
                  <th
                    key={subject.id}
                    scope="col"
                    className="text-subtle px-3 py-3 text-right text-xs font-semibold"
                    title={subject.name}
                  >
                    <abbr title={subject.name} className="no-underline">
                      {subject.code}
                    </abbr>
                  </th>
                ))}
                <th
                  scope="col"
                  className="text-subtle px-3 py-3 text-right text-xs font-semibold uppercase"
                >
                  Avg
                </th>
                <th
                  scope="col"
                  className="text-subtle px-4 py-3 text-right text-xs font-semibold uppercase"
                >
                  Pos
                </th>
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row) => (
                <tr
                  key={row.studentId}
                  className="border-line hover:bg-glass-strong border-b last:border-b-0"
                >
                  <th scope="row" className="px-4 py-2 font-normal whitespace-nowrap">
                    <Link
                      href={`/admin/results/report?studentId=${row.studentId}&termId=${termId}`}
                      className="text-fg font-medium underline-offset-2 hover:underline"
                    >
                      {row.name}
                    </Link>
                  </th>
                  {row.totals.map((total, index) => (
                    <td
                      key={sheet.subjects[index]?.id ?? index}
                      className={cn(
                        'px-3 py-2 text-right tabular-nums',
                        total === null ? 'text-subtle' : 'text-fg',
                      )}
                    >
                      {total ?? '-'}
                    </td>
                  ))}
                  <td className="text-fg px-3 py-2 text-right font-semibold tabular-nums">
                    {row.average?.toFixed(1) ?? '-'}
                  </td>
                  <td className="text-fg px-4 py-2 text-right tabular-nums">
                    {row.position ? ordinal(row.position) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
