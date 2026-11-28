import type { Metadata } from 'next';
import { IdCard } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentPhoto } from '@/components/admin/student-photo';
import { PrintButton } from '@/components/results/print-button';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { listClasses } from '@/server/academic-service';
import { idCardsFor } from '@/server/records-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Student ID cards' };

const Line = ({ label, value }: { label: string; value: string | null }) =>
  value ? (
    <p className="leading-tight">
      <span className="text-subtle">{label}: </span>
      <span className="text-fg font-medium">{value}</span>
    </p>
  ) : null;

/**
 * Credit-card size ID cards (85.6 × 54 mm when printed), for one student or
 * a whole class. Print on card stock, or on A4 and laminate.
 */
export default async function IdCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; studentId?: string }>;
}) {
  const user = await requireStaffPermission('student.read');
  const params = await searchParams;
  const studentId = isUuid(params.studentId) ? params.studentId : undefined;
  const classId = !studentId && isUuid(params.classId) ? params.classId : undefined;
  const [classes, school, result] = await Promise.all([
    listClasses(),
    getSchoolProfile(),
    studentId || classId ? idCardsFor(actorFromUser(user), { studentId, classId }) : null,
  ]);

  return (
    <>
      <div className="no-print">
        <AdminPageHeader
          back={{ href: '/admin/records', label: 'Student records' }}
          title="Student ID cards"
          description="Choose a class to print every current student's card, or open a student's record for one card. Cards use the passport photo on the record."
          actions={result && result.cards.length > 0 ? <PrintButton /> : null}
        />
        <Card className="mb-6 max-w-xl">
          <form
            action="/admin/records/id-cards"
            method="get"
            className="flex flex-wrap items-end gap-3"
          >
            <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm">
              <span className="text-fg font-medium">Class</span>
              <Select name="classId" defaultValue={classId ?? ''}>
                <option value="">Choose a class</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </label>
            <button type="submit" className={buttonClasses('secondary', 'md')}>
              Show cards
            </button>
          </form>
        </Card>
      </div>

      {!result ? null : result.cards.length === 0 ? (
        <Card>
          <EmptyState icon={IdCard} title="No current students to print">
            This class has no active students, or the record is archived.
          </EmptyState>
        </Card>
      ) : (
        <div className="print-area">
          <ul
            className="id-card-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            aria-label="ID cards"
          >
            {result.cards.map((card) => (
              <li
                key={card.id}
                className="id-card border-line-strong bg-canvas-raised flex aspect-[85.6/54] w-full max-w-[360px] flex-col overflow-hidden rounded-xl border"
              >
                <div className="bg-accent text-on-accent flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="truncate text-sm font-bold">{school.schoolName}</span>
                  <span className="text-xs font-semibold tracking-wide whitespace-nowrap uppercase">
                    Student ID
                  </span>
                </div>
                <div className="flex flex-1 gap-3 p-3 text-xs">
                  <StudentPhoto
                    src={card.photoUrl}
                    name={card.name}
                    size="md"
                    className="h-[7.25rem] w-[5.45rem]"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="text-fg text-sm leading-tight font-bold">{card.name}</p>
                    <p className="text-fg font-mono text-sm tabular-nums">{card.admissionNumber}</p>
                    <Line label="Class" value={card.className} />
                    <Line label="Session" value={result.session || null} />
                    <Line label="House" value={card.house} />
                    <Line
                      label="Blood"
                      value={[card.bloodGroup, card.genotype].filter(Boolean).join(' · ') || null}
                    />
                    <Line label="Emergency" value={card.guardianPhone} />
                  </div>
                </div>
                <p className="text-subtle border-line truncate border-t px-3 py-1 text-[0.65rem] leading-tight">
                  If found, return to {school.schoolName}: {school.phone}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
