import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Users } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getRemarksSheet } from '@/server/report-service';

import { RemarksSheet } from './remarks-sheet';

export const metadata: Metadata = { title: 'Report-card remarks' };

export default async function RemarksPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; termId?: string }>;
}) {
  const user = await requireStaffPermission('result.read');
  const { classId, termId } = await searchParams;
  if (!isUuid(classId) || !isUuid(termId)) notFound();
  let sheet;
  try {
    sheet = await getRemarksSheet(actorFromUser(user), classId, termId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{
          href: `/admin/results/class?classId=${classId}&termId=${termId}`,
          label: sheet.className,
        }}
        title={`Remarks: ${sheet.className}`}
        description={`${sheet.termLabel}. The form teacher writes remarks, ratings and attendance; the principal adds a closing remark.`}
      />
      {sheet.published ? (
        <InlineAlert tone="info" title="Published and locked" live={false} className="mb-4">
          These report cards are published. Withdraw the publication on the class page to make
          changes.
        </InlineAlert>
      ) : !sheet.canTeacher && !sheet.canPrincipal ? (
        <InlineAlert tone="info" title="View only" live={false} className="mb-4">
          Only the form teacher of {sheet.className} and the principal can edit these.
        </InlineAlert>
      ) : null}
      {sheet.rows.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No students in this class">
            Place students in the class first.
          </EmptyState>
        </Card>
      ) : (
        <RemarksSheet
          classId={sheet.classId}
          termId={sheet.termId}
          rows={sheet.rows.map((row) => ({ ...row }))}
          canTeacher={sheet.canTeacher}
          canPrincipal={sheet.canPrincipal}
          registerOpened={sheet.registerOpened}
        />
      )}
    </>
  );
}
