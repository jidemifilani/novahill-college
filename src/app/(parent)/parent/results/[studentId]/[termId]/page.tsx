import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { PrintButton } from '@/components/results/print-button';
import { ReportCardView } from '@/components/results/report-card';
import { Eyebrow } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { requireParentOfPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getReportExtras } from '@/server/report-service';
import { getReportCard } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Report card' };

/** A linked child's published report card. Unpublished terms are a 404. */
export default async function ParentReportPage({
  params,
}: {
  params: Promise<{ studentId: string; termId: string }>;
}) {
  const { studentId, termId } = await params;
  if (!isUuid(studentId) || !isUuid(termId)) notFound();
  const [, school] = await Promise.all([requireParentOfPage(studentId), getSchoolProfile()]);

  let report;
  try {
    report = await getReportCard(studentId, termId, { requirePublished: true });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const extras = await getReportExtras(studentId, termId);

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/parent/children/${studentId}`}
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Back
        </Link>
        <PrintButton />
      </div>
      <div className="flex flex-col gap-2">
        <Eyebrow>Report card</Eyebrow>
        <h1 className="text-headline text-fg">{report.termLabel}</h1>
      </div>
      <ReportCardView report={report} schoolName={school.schoolName} extras={extras} />
    </div>
  );
}
