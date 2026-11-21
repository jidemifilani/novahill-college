import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, Users } from 'lucide-react';

import { ExportLink, SearchBox } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentStatusBadge } from '@/components/admin/status-badges';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import { listClasses } from '@/server/academic-service';
import { listStudents } from '@/server/student-service';

export const metadata: Metadata = { title: 'Students' };

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; classId?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('student.read');
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 120) || undefined;
  const classId = isUuid(params.classId) ? params.classId : undefined;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const [result, classes] = await Promise.all([
    listStudents(actorFromUser(user), { q, classId, page, pageSize: 25 }),
    listClasses(),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const href = (next: Record<string, string | undefined>) =>
    `/admin/students?${new URLSearchParams(Object.entries({ q, classId, ...next }).filter((entry): entry is [string, string] => Boolean(entry[1])))}`;

  return (
    <>
      <AdminPageHeader
        title="Students"
        description="The student register. Open a record to edit details, move class or reset a portal password."
        actions={
          <>
            {can(user, 'student.export') ? <ExportLink href="/api/admin/students/export" /> : null}
            {can(user, 'student.promote') ? (
              <Link href="/admin/students/promote" className={buttonClasses('secondary', 'sm')}>
                End-of-session promotion
              </Link>
            ) : null}
            {can(user, 'student.create') ? (
              <Link href="/admin/students/import" className={buttonClasses('secondary', 'sm')}>
                Import from spreadsheet
              </Link>
            ) : null}
            {can(user, 'student.create') ? (
              <Link href="/admin/students/new" className={buttonClasses('primary', 'sm')}>
                <Plus aria-hidden size={16} strokeWidth={1.75} /> Add student
              </Link>
            ) : null}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <SearchBox
          action="/admin/students"
          defaultValue={q}
          placeholder="Search name or admission number"
          hidden={{ classId }}
        />
        <form action="/admin/students" method="get" className="flex items-center gap-2">
          {q ? <input type="hidden" name="q" value={q} /> : null}
          <label htmlFor="class-filter" className="sr-only">
            Filter by class
          </label>
          <select
            id="class-filter"
            name="classId"
            defaultValue={classId ?? ''}
            className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3 text-sm"
          >
            <option value="">All classes</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonClasses('secondary', 'md')}>
            Filter
          </button>
        </form>
      </div>
      {result.items.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={q || classId ? 'No students match' : 'No students yet'}>
            {q || classId
              ? 'Try a different name or class.'
              : 'Add students here, or enrol them from an admitted application.'}
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Students">
          <thead>
            <tr>
              <Th>Admission no.</Th>
              <Th>Name</Th>
              <Th>Class</Th>
              <Th>Status</Th>
              <Th>Guardian phone</Th>
              <Th>Last portal sign-in</Th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((student) => (
              <Tr key={student.id}>
                <Td className="tabular-nums">
                  <Link
                    href={`/admin/students/${student.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {student.admissionNumber}
                  </Link>
                </Td>
                <Td>{student.fullName}</Td>
                <Td className="text-muted">{student.className ?? 'Not placed'}</Td>
                <Td>
                  <StudentStatusBadge status={student.status} />
                </Td>
                <Td className="text-muted">{student.guardianPhone}</Td>
                <Td className="text-muted">
                  {student.lastLoginAt ? formatDate(student.lastLoginAt) : 'Never'}
                </Td>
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
          noun="students"
          hrefFor={(target) => href({ page: String(target) })}
        />
      </div>
    </>
  );
}
