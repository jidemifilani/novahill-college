import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowLeft, TimerOff } from 'lucide-react';

import { PrintButton } from '@/components/results/print-button';
import { ReportCardView } from '@/components/results/report-card';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/utils';
import { getReportExtras } from '@/server/report-service';
import { RESULT_VIEW_COOKIE, openResultPass } from '@/server/result-pin-service';
import { getReportCard } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Report card', robots: { index: false } };

/**
 * The report card the result checker opened. The page reads only the
 * HttpOnly pass the checker set; the URL carries nothing, so a shared or
 * bookmarked link shows nobody's result.
 */
export default async function ResultViewPage() {
  const [jar, school] = await Promise.all([cookies(), getSchoolProfile()]);
  const pass = await openResultPass(jar.get(RESULT_VIEW_COOKIE)?.value);

  let report = null;
  if (pass) {
    try {
      report = await getReportCard(pass.studentId, pass.termId, { requirePublished: true });
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
    }
  }

  if (!pass || !report) {
    return (
      <Section className="max-w-3xl pt-14 pb-10 sm:pt-20">
        <h1 className="sr-only">Report card</h1>
        <Card>
          <EmptyState
            icon={TimerOff}
            title="This result is no longer open"
            action={
              <Link href="/results/check" className={buttonClasses('primary', 'md')}>
                Go to the result checker
              </Link>
            }
          >
            A result stays open for 30 minutes after the PIN is entered. Enter the PIN again to
            reopen it; each entry counts as one use.
          </EmptyState>
        </Card>
      </Section>
    );
  }

  const extras = await getReportExtras(pass.studentId, pass.termId);
  const usesLeft = pass.maxUses - pass.useCount;

  return (
    <Section className="pt-10 pb-10 sm:pt-14">
      <div className="flex flex-col gap-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/results/check"
            className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
          >
            <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Check another result
          </Link>
          <PrintButton />
        </div>
        <div className="no-print flex flex-col gap-2">
          <Eyebrow>Report card</Eyebrow>
          <h1 className="text-headline text-fg">{report.termLabel}</h1>
          <p className="text-muted text-sm">
            PIN {pass.serial}: {usesLeft} {usesLeft === 1 ? 'use' : 'uses'} left. Open until{' '}
            {formatDateTime(pass.expiresAt)}.
          </p>
        </div>
        <ReportCardView report={report} schoolName={school.schoolName} extras={extras} />
      </div>
    </Section>
  );
}
