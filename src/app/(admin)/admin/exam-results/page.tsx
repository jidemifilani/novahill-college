import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import type { ExamName } from '@/lib/validation/website';
import { listExamResults } from '@/server/showcase-service';

import { ExamResultsManager } from './exam-results-manager';

export const metadata: Metadata = { title: 'Exam results' };

export default async function AdminExamResultsPage() {
  const user = await requireStaffPermission('exam_result.manage');
  const rows = await listExamResults(actorFromUser(user));
  // External results arrive in the autumn; default to the most recent sitting.
  const defaultYear = new Date().getUTCFullYear();

  return (
    <>
      <AdminPageHeader
        title="Exam results"
        description="WAEC, NECO and BECE results year by year, for the public results page. Enter the real figures, including weaker years: parents trust a complete record."
      />
      <ExamResultsManager
        defaultYear={defaultYear}
        rows={rows.map((row) => ({
          id: row.id,
          year: row.year,
          exam: row.exam as ExamName,
          candidates: row.candidates,
          fiveCreditsWithCore: row.fiveCreditsWithCore,
          distinctions: row.distinctions,
          note: row.note,
          isPublished: row.isPublished,
        }))}
      />
    </>
  );
}
