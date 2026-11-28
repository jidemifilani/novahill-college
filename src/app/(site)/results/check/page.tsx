import type { Metadata } from 'next';
import Link from 'next/link';
import { FileSearch } from 'lucide-react';

import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { isUuid } from '@/lib/ids';
import { formatNaira } from '@/lib/money';
import { getResultPinSettings, listCheckableTerms } from '@/server/result-pin-service';

import { CheckForm } from './check-form';

export const metadata: Metadata = {
  title: 'Result checker',
  description: "Open and print a student's term report card with a result PIN.",
};

export default async function ResultCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ admission?: string; term?: string }>;
}) {
  const [query, terms, settings] = await Promise.all([
    searchParams,
    listCheckableTerms(),
    getResultPinSettings(),
  ]);
  const admissionNumber =
    typeof query.admission === 'string' && /^[A-Za-z0-9/-]{3,32}$/.test(query.admission)
      ? query.admission.toUpperCase()
      : '';
  const termId =
    typeof query.term === 'string' && isUuid(query.term) && terms.some((t) => t.id === query.term)
      ? query.term
      : (terms[0]?.id ?? '');

  return (
    <Section className="max-w-3xl pt-14 pb-10 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Results</Eyebrow>
        <h1 className="text-headline text-fg">Result checker</h1>
        <p className="text-muted text-lg">
          Enter the admission number, the term and the 12-digit result PIN to open the report card.
          Each PIN works {settings.maxUses} {settings.maxUses === 1 ? 'time' : 'times'}; the result
          stays open for 30 minutes so you can print it or save it as a PDF.
        </p>
      </div>
      {terms.length === 0 ? (
        <Card>
          <EmptyState icon={FileSearch} title="No results have been released yet">
            Report cards appear here once the school publishes them at the end of each term.
          </EmptyState>
        </Card>
      ) : (
        <CheckForm terms={terms} initial={{ admissionNumber, termId }} />
      )}
      {settings.priceNaira > 0 ? (
        <p className="text-muted mt-6">
          No PIN yet?{' '}
          <Link
            href="/results/buy"
            className="text-accent-text font-medium underline underline-offset-2"
          >
            Buy a result PIN online ({formatNaira(settings.priceNaira * 100)})
          </Link>{' '}
          or at the bursary. Parents can also open results in the parent portal.
        </p>
      ) : null}
    </Section>
  );
}
