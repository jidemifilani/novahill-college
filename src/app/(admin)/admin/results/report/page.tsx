import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AdminPageHeader } from '@/components/admin/page-header';
import { PrintButton } from '@/components/results/print-button';
import { ReportCardView } from '@/components/results/report-card';
import { InlineAlert } from '@/components/ui/feedback';
import { NotFoundError } from '@/lib/api/errors';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getReportExtras } from '@/server/report-service';
import { getReportCard } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Report card' };

/** Staff may preview a report before it is published; students never can. */
export default async function StaffReportPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string; termId?: string }>;
}) {
  await requireStaffPermission('result.read');
  const { studentId, termId } = await searchParams;
  if (!isUuid(studentId) || !isUuid(termId)) notFound();

  let report;
  try {
    report = await getReportCard(studentId, termId, { requirePublished: false });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const school = await getSchoolProfile();

  const extras = await getReportExtras(studentId, termId);

  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/students/${studentId}`, label: 'Student record' }}
        title={`${report.student.name}: ${report.termLabel}`}
        actions={<PrintButton />}
      />
      {!report.published ? (
        <InlineAlert
          tone="warning"
          title="Draft: not yet visible to the student"
          live={false}
          className="mb-4"
        >
          These results are provisional until the class is published.
        </InlineAlert>
      ) : null}
      <ReportCardView report={report} schoolName={school.schoolName} extras={extras} />
    </>
  );
}
