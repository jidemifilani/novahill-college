import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, IdCard } from 'lucide-react';

import { ExportLink } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentPhoto } from '@/components/admin/student-photo';
import { StudentStatusBadge } from '@/components/admin/status-badges';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import type { StudentStatus } from '@/generated/prisma/enums';
import {
  RECORD_SHOW_VALUES,
  listRecords,
  recordFilterOptions,
  type RecordShow,
} from '@/server/records-service';

export const metadata: Metadata = { title: 'Student records' };

const SHOW_LABEL: Record<RecordShow, string> = {
  all: 'Everyone, past and present',
  current: 'Current students',
  left: 'Graduated or withdrawn',
  archived: 'Archived records',
};

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    session?: string;
    class?: string;
    show?: string;
    page?: string;
  }>;
}) {
  const user = await requireStaffPermission('student.read');
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 120) || undefined;
  const sessionId = isUuid(params.session) ? params.session : undefined;
  const classLabel = sessionId && params.class ? params.class.slice(0, 64) : undefined;
  const show = (RECORD_SHOW_VALUES as readonly string[]).includes(params.show ?? '')
    ? (params.show as RecordShow)
    : 'all';
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const filters = { q, sessionId, classLabel, show };
  const [result, options] = await Promise.all([
    listRecords(actorFromUser(user), { ...filters, page, pageSize: 30 }),
    recordFilterOptions(sessionId),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const query = (next: Record<string, string | undefined>) =>
    new URLSearchParams(
      Object.entries({ q, session: sessionId, class: classLabel, show, ...next }).filter(
        (entry): entry is [string, string] => Boolean(entry[1]) && entry[1] !== 'all',
      ),
    ).toString();
  const sessionName = options.sessions.find((session) => session.id === sessionId)?.name;

  return (
    <>
      <AdminPageHeader
        title="Student records"
        description="Every student the school has had, kept permanently: details, photo and the class they were in each session. Open a record for the full sheet, results and fees."
        actions={
          <>
            {can(user, 'student.export') ? (
              <ExportLink href={`/api/admin/records/export?${query({})}`} label="Export CSV" />
            ) : null}
            <Link href="/admin/records/id-cards" className={buttonClasses('secondary', 'sm')}>
              <IdCard aria-hidden size={16} strokeWidth={1.75} /> ID cards
            </Link>
          </>
        }
      />
      <Card className="mb-6">
        <form
          action="/admin/records"
          method="get"
          className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.4fr_auto]"
        >
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-fg font-medium">Search</span>
            <Input
              name="q"
              defaultValue={q}
              placeholder="Name, admission number or parent's phone"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-fg font-medium">Session</span>
            <Select name="session" defaultValue={sessionId ?? ''}>
              <option value="">Any session</option>
              {options.sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-fg font-medium">Class that session</span>
            <Select name="class" defaultValue={classLabel ?? ''} disabled={!sessionId}>
              <option value="">{sessionId ? 'Any class' : 'Choose a session first'}</option>
              {options.classes.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-fg font-medium">Show</span>
            <Select name="show" defaultValue={show}>
              {RECORD_SHOW_VALUES.map((value) => (
                <option key={value} value={value}>
                  {SHOW_LABEL[value]}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" className={buttonClasses('secondary', 'md')}>
            Find records
          </button>
        </form>
      </Card>

      {result.items.length === 0 ? (
        <Card>
          <EmptyState icon={Archive} title="No records match">
            Try a shorter name, another session, or show everyone, past and present.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <Table
            caption={
              sessionName
                ? `Students in ${classLabel ? `${classLabel}, ` : ''}${sessionName}`
                : 'Student records'
            }
          >
            <thead>
              <tr>
                <Th>
                  <span className="sr-only">Photo</span>
                </Th>
                <Th>Student</Th>
                <Th>{sessionName ? `Class in ${sessionName}` : 'Class now'}</Th>
                <Th>Years</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((row) => (
                <Tr key={row.id}>
                  <Td className="w-14">
                    <StudentPhoto src={row.photoUrl} name={row.name} />
                  </Td>
                  <Td>
                    <Link
                      href={`/admin/records/${row.id}`}
                      className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                    >
                      {row.name}
                    </Link>
                    <span className="text-muted block text-xs tabular-nums">
                      {row.admissionNumber}
                    </span>
                  </Td>
                  <Td>{(sessionName ? row.classInSession : row.currentClass) ?? '—'}</Td>
                  <Td className="text-muted whitespace-nowrap tabular-nums">
                    {row.firstSession
                      ? row.firstSession === row.lastSession
                        ? row.firstSession
                        : `${row.firstSession} to ${row.lastSession}`
                      : '—'}
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      <StudentStatusBadge status={row.status as StudentStatus} />
                      {row.archived ? <Badge tone="neutral">Archived</Badge> : null}
                    </span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination
            page={result.page}
            totalPages={totalPages}
            hrefFor={(next) =>
              `/admin/records?${query({ page: next > 1 ? String(next) : undefined })}`
            }
            total={result.total}
            noun="records"
          />
        </div>
      )}
    </>
  );
}
