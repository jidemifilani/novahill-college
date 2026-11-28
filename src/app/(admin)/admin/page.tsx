import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, ClipboardList, FileSpreadsheet, Inbox, Mail, Users } from 'lucide-react';

import { ApplicationsChart } from '@/components/admin/charts-lazy';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Stat } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPage, requireStaffPermission } from '@/lib/auth/guards';
import { APPLICATION_STATUS_LABEL, TERM_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatNumber } from '@/lib/utils';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import { getDashboard } from '@/server/dashboard-service';

export const metadata: Metadata = { title: 'Dashboard' };

const PIPELINE: ApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'EXAM_SCHEDULED',
  'OFFERED',
  'ADMITTED',
  'DECLINED',
  'WITHDRAWN',
];

export default async function DashboardPage() {
  // Gate staff have one job: send them straight to it.
  const signedIn = await requireStaffPage();
  if (!can(signedIn, 'dashboard.view') && can(signedIn, 'pickup.check')) redirect('/admin/pickup');
  const user = await requireStaffPermission('dashboard.view');
  const data = await getDashboard(actorFromUser(user));
  const statusCounts = new Map(
    (data.admissions?.byStatus ?? []).map((row) => [row.status, row.count]),
  );
  const maxStatus = Math.max(1, ...statusCounts.values());
  const female = data.students?.byGender.find((row) => row.gender === 'FEMALE')?.count ?? 0;

  return (
    <>
      <AdminPageHeader
        title={`Good day, ${user.firstName}`}
        description={
          data.term
            ? `${TERM_LABEL[data.term.name]}, ${data.term.session} session.`
            : 'No current term is set. Set one under Classes & subjects.'
        }
      />

      <div className="grid grid-flow-dense auto-rows-auto gap-4 md:grid-cols-2 xl:grid-cols-4">
        {data.admissions ? (
          <Card holo className="flex flex-col gap-3">
            <ClipboardList aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
            <Stat
              label="Applications to act on"
              value={data.admissions.open}
              hint="Submitted, in review or awaiting the assessment"
            />
            <Link
              href="/admin/admissions?status=SUBMITTED"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              Review new applications <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </Card>
        ) : null}
        {data.newMessages !== null ? (
          <Card className="flex flex-col gap-3">
            <Mail aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
            <Stat
              label="Unread messages"
              value={data.newMessages}
              hint="From the website contact form"
            />
            <Link
              href="/admin/messages?status=NEW"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              Open the inbox <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </Card>
        ) : null}
        {data.students ? (
          <Card className="flex flex-col gap-3">
            <Users aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
            <Stat
              label="Active students"
              value={formatNumber(data.students.total)}
              hint={`${female} girls, ${data.students.total - female} boys`}
            />
          </Card>
        ) : null}
        {data.results ? (
          <Card className="flex flex-col gap-3">
            <FileSpreadsheet
              aria-hidden
              size={24}
              strokeWidth={1.75}
              className="text-accent-text"
            />
            <Stat
              label="Classes with published results"
              value={`${data.results.publishedClasses} of ${data.results.classes}`}
              hint={`${formatNumber(data.results.completeScores)} complete scores this term`}
            />
          </Card>
        ) : null}

        {data.admissions ? (
          <Card
            as="section"
            aria-labelledby="chart-heading"
            className="md:col-span-2 xl:col-span-3"
          >
            <h2 id="chart-heading" className="text-fg text-lg font-semibold">
              Applications per month
            </h2>
            <p className="text-subtle mb-4 text-sm">Last six months, all classes</p>
            <ApplicationsChart data={data.admissions.perMonth} />
          </Card>
        ) : null}

        {data.admissions ? (
          <Card
            as="section"
            aria-labelledby="pipeline-heading"
            className="md:col-span-2 xl:col-span-1"
          >
            <h2 id="pipeline-heading" className="text-fg mb-4 text-lg font-semibold">
              Where applications stand
            </h2>
            <ul className="flex flex-col gap-3">
              {PIPELINE.map((status) => {
                const count = statusCounts.get(status) ?? 0;
                return (
                  <li key={status}>
                    <Link
                      href={`/admin/admissions?status=${status}`}
                      className="group focus-visible:ring-accent flex flex-col gap-1.5 rounded-md outline-none focus-visible:ring-2"
                    >
                      <span className="flex justify-between text-sm">
                        <span className="text-muted group-hover:text-fg">
                          {APPLICATION_STATUS_LABEL[status]}
                        </span>
                        <span className="text-fg font-semibold tabular-nums">{count}</span>
                      </span>
                      <span
                        className="bg-glass-strong block h-2 overflow-hidden rounded-full"
                        aria-hidden
                      >
                        <span
                          className="bg-chart block h-full rounded-full"
                          style={{ width: `${(count / maxStatus) * 100}%` }}
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}

        {data.admissions && data.admissions.funnel.length > 0 ? (
          <Card
            as="section"
            aria-labelledby="funnel-heading"
            className="md:col-span-2 xl:col-span-4"
          >
            <h2 id="funnel-heading" className="text-fg text-lg font-semibold">
              Where families come from
            </h2>
            <p className="text-subtle mb-4 text-sm">
              Last 12 months, by the answer to &quot;How did you hear about us?&quot;. Spend
              marketing effort where offers turn into enrolments.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <caption className="sr-only">Applications, offers and enrolments by source</caption>
                <thead>
                  <tr className="border-line text-subtle border-b text-xs tracking-wide uppercase">
                    <th scope="col" className="py-2 pr-4 font-semibold">
                      Source
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      Applied
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      Offered
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      Enrolled
                    </th>
                    <th scope="col" className="py-2 text-right font-semibold">
                      Enrolled of applied
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.admissions.funnel.map((row) => (
                    <tr key={row.source} className="border-line border-b last:border-b-0">
                      <th scope="row" className="text-fg py-2 pr-4 font-medium">
                        {row.source}
                      </th>
                      <td className="text-fg py-2 pr-4 text-right tabular-nums">{row.applied}</td>
                      <td className="text-fg py-2 pr-4 text-right tabular-nums">{row.offered}</td>
                      <td className="text-fg py-2 pr-4 text-right tabular-nums">{row.admitted}</td>
                      <td className="text-fg py-2 text-right font-semibold tabular-nums">
                        {row.applied ? Math.round((row.admitted / row.applied) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}

        {data.myAssignments.length > 0 ||
        (can(user, 'result.enter') && !can(user, 'result.enter_any')) ? (
          <Card
            as="section"
            aria-labelledby="teaching-heading"
            className="md:col-span-2 xl:col-span-4"
          >
            <h2 id="teaching-heading" className="text-fg mb-4 text-lg font-semibold">
              My score sheets
            </h2>
            {data.myAssignments.length === 0 ? (
              <EmptyState icon={Inbox} title="No classes assigned to you yet" className="py-6">
                The exams officer assigns teachers to classes and subjects. Once that is done, your
                score sheets appear here.
              </EmptyState>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {data.myAssignments.map((assignment) => (
                  <li key={assignment.id}>
                    <Link
                      href={`/admin/results/sheet?classId=${assignment.classId}&subjectId=${assignment.subjectId}${data.term ? `&termId=${data.term.id}` : ''}`}
                      className={buttonClasses('secondary', 'md', 'w-full justify-between')}
                    >
                      <span className="flex min-w-0 flex-col items-start leading-tight">
                        <span className="truncate">{assignment.subjectName}</span>
                        <span className="text-subtle truncate text-xs font-normal">
                          {assignment.className}
                        </span>
                      </span>
                      <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}
      </div>
    </>
  );
}
