import type { Metadata } from 'next';
import { Trophy } from 'lucide-react';

import { Reveal, RevealGroup, RevealItem } from '@/components/motion/reveal';
import { PageHero, SectionHeading } from '@/components/site/blocks';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Section, Stat } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { formatNumber } from '@/lib/utils';
import { listPublishedExamResults } from '@/server/showcase-service';

export const metadata: Metadata = {
  title: 'Exam results',
  description: 'WAEC, NECO and BECE results year by year, including every year, not just the best.',
};

const EXAM_LABEL: Record<string, string> = {
  WAEC: 'WASSCE (WAEC)',
  NECO: 'SSCE (NECO)',
  BECE: 'BECE (Junior WAEC)',
};

const rate = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;

export default async function ExamResultsPage() {
  const rows = await listPublishedExamResults();
  const latestByExam = ['WAEC', 'NECO', 'BECE']
    .map((exam) => rows.find((row) => row.exam === exam))
    .filter((row) => row !== undefined);
  // WAEC first: it is the result most parents look for.
  const exams = ['WAEC', 'NECO', 'BECE'].filter((exam) => rows.some((row) => row.exam === exam));

  return (
    <>
      <PageHero eyebrow="Academics" title="Our exam results">
        <p>
          Every year&apos;s results, in full. The headline figure is the share of candidates with
          five or more credits including English and Mathematics: the standard that universities and
          employers look for.
        </p>
      </PageHero>

      {rows.length === 0 ? (
        <Section>
          <Card>
            <EmptyState icon={Trophy} title="Results will be published here">
              The school is gathering its records. Ask the admissions office for recent results in
              the meantime.
            </EmptyState>
          </Card>
        </Section>
      ) : (
        <>
          <Section labelledBy="latest-heading" className="mt-4">
            <h2 id="latest-heading" className="sr-only">
              Latest results
            </h2>
            <RevealGroup className="grid gap-4 sm:grid-cols-3">
              {latestByExam.map((row) => (
                <RevealItem key={row.id}>
                  <Card className="flex h-full flex-col gap-2">
                    <Stat
                      label={`${EXAM_LABEL[row.exam] ?? row.exam} ${row.year}`}
                      value={`${rate(row.fiveCreditsWithCore, row.candidates)}%`}
                      hint={`${formatNumber(row.fiveCreditsWithCore)} of ${formatNumber(row.candidates)} candidates with 5+ credits incl. English & Maths`}
                    />
                    {row.note ? <p className="text-muted text-sm">{row.note}</p> : null}
                  </Card>
                </RevealItem>
              ))}
            </RevealGroup>
          </Section>

          {exams.map((exam) => {
            const history = rows.filter((row) => row.exam === exam);
            return (
              <Section key={exam} labelledBy={`history-${exam}`} className="mt-16">
                <SectionHeading
                  id={`history-${exam}`}
                  eyebrow="Year by year"
                  title={EXAM_LABEL[exam] ?? exam}
                />
                <Reveal>
                  <Table caption={`${EXAM_LABEL[exam] ?? exam} results by year`}>
                    <thead>
                      <tr>
                        <Th>Year</Th>
                        <Th>Candidates</Th>
                        <Th>5+ credits incl. English & Maths</Th>
                        <Th>Distinctions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((row) => (
                        <Tr key={row.id}>
                          <Td className="font-semibold tabular-nums">{row.year}</Td>
                          <Td className="text-muted tabular-nums">
                            {formatNumber(row.candidates)}
                          </Td>
                          <Td className="tabular-nums">
                            <span className="text-fg font-semibold">
                              {rate(row.fiveCreditsWithCore, row.candidates)}%
                            </span>{' '}
                            <span className="text-muted">
                              ({formatNumber(row.fiveCreditsWithCore)})
                            </span>
                          </Td>
                          <Td className="text-muted tabular-nums">
                            {row.distinctions === null ? '—' : formatNumber(row.distinctions)}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </Reveal>
              </Section>
            );
          })}
        </>
      )}
    </>
  );
}
