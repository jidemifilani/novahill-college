import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { PrintButton } from '@/components/results/print-button';
import { ReportCardView } from '@/components/results/report-card';
import { ResultLocked } from '@/components/results/result-locked';
import { Eyebrow } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { requireStudentPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getReportExtras } from '@/server/report-service';
import { resultAccessFor } from '@/server/result-pin-service';
import { getReportCard } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Report card', robots: { index: false } };

/**
 * A student only ever loads their own report (the id comes from the session,
 * never the URL) and only for a published term; anything else is a 404.
 * When the school sells result PINs, a term without one shows how to get it.
 */
export default async function ReportPage({ params }: { params: Promise<{ termId: string }> }) {
  const [{ termId }, student, school] = await Promise.all([
    params,
    requireStudentPage(),
    getSchoolProfile(),
  ]);
  if (!isUuid(termId)) notFound();

  let report;
  try {
    report = await getReportCard(student.id, termId, { requirePublished: true });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const access = await resultAccessFor(student.id, termId);
  const extras = access.open ? await getReportExtras(student.id, termId) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/portal"
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Back to overview
        </Link>
        {extras ? <PrintButton /> : null}
      </div>
      <div className="flex flex-col gap-2">
        <Eyebrow>Report card</Eyebrow>
        <h1 className="text-headline text-fg">{report.termLabel}</h1>
      </div>
      {extras ? (
        <ReportCardView report={report} schoolName={school.schoolName} extras={extras} />
      ) : (
        <ResultLocked
          priceNaira={access.settings.priceNaira}
          maxUses={access.settings.maxUses}
          freeWithFullFees={access.settings.freeWithFullFees}
        />
      )}
    </div>
  );
}
