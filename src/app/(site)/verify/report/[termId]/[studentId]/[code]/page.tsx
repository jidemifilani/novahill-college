import type { Metadata } from 'next';
import { ShieldCheck, ShieldX } from 'lucide-react';

import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { isUuid } from '@/lib/ids';
import { formatDateLong } from '@/lib/utils';
import { verifyReportCard } from '@/server/report-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Check a report card', robots: { index: false } };

/**
 * Where a report card's QR code leads (recommendation 33). Shows just enough
 * to match the paper in hand: name, admission number, class and term. Scores
 * are not shown, so a lost card reveals nothing more than the card itself.
 */
export default async function VerifyReportPage({
  params,
}: {
  params: Promise<{ termId: string; studentId: string; code: string }>;
}) {
  const { termId, studentId, code } = await params;
  const [school, result] = await Promise.all([
    getSchoolProfile(),
    isUuid(termId) && isUuid(studentId) && /^[0-9a-f]{20}$/.test(code)
      ? verifyReportCard(termId, studentId, code)
      : Promise.resolve(null),
  ]);

  return (
    <Section className="max-w-xl pt-14 pb-16 sm:pt-20">
      <Card holo className="flex flex-col gap-5">
        <Eyebrow>{school.schoolName}</Eyebrow>
        {result ? (
          <>
            <div className="flex items-center gap-3">
              <ShieldCheck aria-hidden size={24} strokeWidth={1.75} className="text-success" />
              <h1 className="text-title text-fg">Genuine report card</h1>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-subtle">Student</dt>
                <dd className="text-fg font-semibold">{result.name}</dd>
              </div>
              <div>
                <dt className="text-subtle">Admission number</dt>
                <dd className="text-fg font-semibold tabular-nums">{result.admissionNumber}</dd>
              </div>
              <div>
                <dt className="text-subtle">Class</dt>
                <dd className="text-fg font-semibold">{result.className}</dd>
              </div>
              <div>
                <dt className="text-subtle">Term</dt>
                <dd className="text-fg font-semibold">{result.termLabel}</dd>
              </div>
            </dl>
            <p className="text-muted text-sm">
              Issued by {school.schoolName} and published on {formatDateLong(result.publishedAt)}.
              If any detail on the paper differs, contact the school on {school.phone}.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <ShieldX aria-hidden size={24} strokeWidth={1.75} className="text-danger" />
              <h1 className="text-title text-fg">We could not confirm this report card</h1>
            </div>
            <p className="text-muted">
              The code does not match a published report card from {school.schoolName}. The card may
              have been altered, or the link may be incomplete. Contact the school on {school.phone}{' '}
              or {school.email} to check it.
            </p>
          </>
        )}
      </Card>
    </Section>
  );
}
