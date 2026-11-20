import type { Metadata } from 'next';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';

import { ExportLink, FilterPills, SearchBox } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { ApplicationStatusBadge } from '@/components/admin/status-badges';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { APPLICATION_STATUS_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import { countApplicationsByStatus, listApplications } from '@/server/application-service';

export const metadata: Metadata = { title: 'Admissions' };

const STATUSES = Object.keys(APPLICATION_STATUS_LABEL) as ApplicationStatus[];

export default async function AdmissionsListPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('application.read');
  const actor = actorFromUser(user);
  const params = await searchParams;
  const status = STATUSES.find((value) => value === params.status);
  const q = params.q?.trim().slice(0, 120) || undefined;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);

  const [result, counts] = await Promise.all([
    listApplications(actor, { status, q, page, pageSize: 20 }),
    countApplicationsByStatus(actor),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const query = (next: Record<string, string | undefined>) =>
    `/admin/admissions?${new URLSearchParams(Object.entries({ status, q, ...next }).filter((entry): entry is [string, string] => Boolean(entry[1])))}`;
  const all = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <>
      <AdminPageHeader
        title="Admissions"
        description="Every online application, newest first. Open one to review it, schedule the assessment or enrol the student."
        actions={
          <>
            <Link href="/admin/admissions/sessions" className={buttonClasses('secondary', 'sm')}>
              Assessment sessions
            </Link>
            {can(user, 'application.export') ? (
              <ExportLink href="/api/admin/applications/export" />
            ) : null}
          </>
        }
      />
      <div className="mb-6 flex flex-col gap-4">
        <FilterPills
          label="Filter by status"
          active={status}
          options={[
            {
              value: undefined,
              label: 'All',
              href: query({ status: undefined, page: undefined }),
              count: all,
            },
            ...STATUSES.map((value) => ({
              value,
              label: APPLICATION_STATUS_LABEL[value],
              href: query({ status: value, page: undefined }),
              count: counts[value] ?? 0,
            })),
          ]}
        />
        <SearchBox
          action="/admin/admissions"
          defaultValue={q}
          placeholder="Search name, reference or email"
          hidden={{ status }}
        />
      </div>

      {result.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title={q || status ? 'No applications match' : 'No applications yet'}
          >
            {q || status
              ? 'Try another status or a shorter search.'
              : 'Applications submitted on the website appear here straight away.'}
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Admission applications">
          <thead>
            <tr>
              <Th>Reference</Th>
              <Th>Applicant</Th>
              <Th>Class</Th>
              <Th>Status</Th>
              <Th>Parent or guardian</Th>
              <Th>Submitted</Th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((row) => (
              <Tr key={row.id}>
                <Td className="font-medium tabular-nums">
                  <Link
                    href={`/admin/admissions/${row.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {row.reference}
                  </Link>
                </Td>
                <Td>{row.applicant}</Td>
                <Td>{row.entryLevel}</Td>
                <Td>
                  <ApplicationStatusBadge status={row.status} />
                </Td>
                <Td>
                  <span className="block">{row.guardianName}</span>
                  <span className="text-subtle text-xs">{row.guardianPhone}</span>
                </Td>
                <Td className="text-muted">{formatDate(row.createdAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <div className="mt-4">
        <Pagination
          page={page}
          totalPages={totalPages}
          total={result.total}
          noun="applications"
          hrefFor={(target) => query({ page: String(target) })}
        />
      </div>
    </>
  );
}
