import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Users } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { ForbiddenError, NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getScoreSheet } from '@/server/result-service';

import { ScoreImport } from './score-import';
import { ScoreSheet } from './score-sheet';

export const metadata: Metadata = { title: 'Score sheet' };

export default async function ScoreSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; subjectId?: string; termId?: string }>;
}) {
  const user = await requireAnyStaffPermission('result.read', 'result.enter', 'result.enter_any');
  const { classId, subjectId, termId } = await searchParams;
  if (!isUuid(classId) || !isUuid(subjectId) || !isUuid(termId)) notFound();

  let sheet;
  try {
    sheet = await getScoreSheet(actorFromUser(user), { classId, subjectId, termId });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    if (error instanceof ForbiddenError) redirect('/admin/no-access');
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/results?termId=${termId}`, label: 'All score sheets' }}
        title={`${sheet.subjectName}: ${sheet.className}`}
        description={`${sheet.termLabel}. Scores save by themselves.`}
      />
      {sheet.rows.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No students in this class">
            Place students in the class from the Students area, then come back to enter scores.
          </EmptyState>
        </Card>
      ) : (
        <>
          <ScoreSheet
            // A fresh sheet after an upload or a change of term, not the old one patched.
            key={`${classId}:${subjectId}:${termId}:${sheet.version}`}
            userId={user.id}
            classId={sheet.classId}
            subjectId={sheet.subjectId}
            termId={sheet.termId}
            rows={sheet.rows}
            canEdit={sheet.canEdit}
            published={sheet.published}
          />
          {sheet.canEdit ? (
            <ScoreImport
              classId={sheet.classId}
              subjectId={sheet.subjectId}
              termId={sheet.termId}
            />
          ) : null}
        </>
      )}
    </>
  );
}
