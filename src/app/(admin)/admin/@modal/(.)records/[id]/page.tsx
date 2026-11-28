import { Phone } from 'lucide-react';

import { StudentPhoto } from '@/components/admin/student-photo';
import { StudentStatusBadge } from '@/components/admin/status-badges';
import { RoutePanel } from '@/components/ui/route-panel';
import { Badge } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatDate } from '@/lib/utils';
import { getStudentRecord } from '@/server/records-service';

/** A quick look at a student's record from the archive list; the full sheet prints. */
export default async function RecordPanel({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('student.read');
  const { id } = await params;
  if (!isUuid(id)) return null;
  let record;
  try {
    record = await getStudentRecord(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const name = [record.firstName, record.middleName, record.lastName].filter(Boolean).join(' ');

  return (
    <RoutePanel
      path={`/admin/records/${record.id}`}
      title={name}
      description={`${record.admissionNumber} · ${record.class?.name ?? 'No class now'}`}
    >
      <div className="flex flex-col gap-6">
        <div className="flex gap-4">
          <StudentPhoto src={record.photoUrl} name={name} size="md" />
          <dl className="grid flex-1 grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-subtle">Status</dt>
              <dd className="flex flex-wrap gap-1">
                <StudentStatusBadge status={record.status} />
                {record.deletedAt ? <Badge tone="neutral">Archived</Badge> : null}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Date of birth</dt>
              <dd className="text-fg">{formatDate(record.dateOfBirth)}</dd>
            </div>
            <div>
              <dt className="text-subtle">Enrolled</dt>
              <dd className="text-fg">{formatDate(record.enrolledOn)}</dd>
            </div>
            <div>
              <dt className="text-subtle">Blood group · genotype</dt>
              <dd className="text-fg">
                {[record.bloodGroup, record.genotype].filter(Boolean).join(' · ') || '—'}
              </dd>
            </div>
          </dl>
        </div>
        <section aria-labelledby="panel-family" className="flex flex-col gap-1 text-sm">
          <h3 id="panel-family" className="text-fg text-base font-semibold">
            Parent or guardian
          </h3>
          <p className="text-fg">{record.guardianName}</p>
          <a
            href={`tel:${record.guardianPhone.replace(/[^+0-9]/g, '')}`}
            className="text-accent-text inline-flex min-h-11 items-center gap-2"
          >
            <Phone aria-hidden size={16} strokeWidth={1.75} /> {record.guardianPhone}
          </a>
        </section>
        <section aria-labelledby="panel-classes" className="flex flex-col gap-2">
          <h3 id="panel-classes" className="text-fg text-base font-semibold">
            Class by session
          </h3>
          {record.classHistory.length === 0 ? (
            <p className="text-muted text-sm">No class history recorded yet.</p>
          ) : (
            <ul className="flex flex-col text-sm">
              {record.classHistory.map((entry) => (
                <li
                  key={entry.session.name}
                  className="border-line flex justify-between gap-3 border-t py-2 first:border-t-0"
                >
                  <span className="text-muted tabular-nums">{entry.session.name}</span>
                  <span className="text-fg">{entry.classLabel}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="panel-terms" className="flex flex-col gap-2">
          <h3 id="panel-terms" className="text-fg text-base font-semibold">
            Recent terms
          </h3>
          {record.results.length === 0 ? (
            <p className="text-muted text-sm">No scores recorded yet.</p>
          ) : (
            <ul className="flex flex-col text-sm">
              {record.results
                .slice(-4)
                .reverse()
                .map((term) => (
                  <li
                    key={term.termId}
                    className="border-line flex justify-between gap-3 border-t py-2 first:border-t-0"
                  >
                    <span className="text-fg">{term.label}</span>
                    <span className="text-muted tabular-nums">
                      {term.average !== null ? `Average ${term.average}` : '—'}
                      {term.attendance ? ` · ${term.attendance}` : ''}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </section>
        <p className="text-muted text-sm">
          Open the full page (top right) for the complete, printable record.
        </p>
      </div>
    </RoutePanel>
  );
}
