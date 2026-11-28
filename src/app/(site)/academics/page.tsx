import type { Metadata } from 'next';
import { ArrowRight, BookOpen, Calculator, FlaskConical, Landmark, Scale } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { buildSlides, PhotoFrame } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card, Section } from '@/components/ui/surface';
import { JUNIOR_SUBJECTS, STREAMS } from '@/content/site';
import type { PhotoKey } from '@/content/photos';
import { GRADE_SCALE, SCORE_LIMITS } from '@/lib/grading';
import { isLiteRequest } from '@/server/low-data';

export const metadata: Metadata = {
  title: 'Academics',
  description: 'Junior and senior secondary curriculum, streams, examinations and assessment.',
};

const STREAM_ICON = { SCIENCE: FlaskConical, COMMERCIAL: Calculator, HUMANITIES: Scale } as const;
const STREAM_PHOTO: Record<'SCIENCE' | 'COMMERCIAL' | 'HUMANITIES', PhotoKey> = {
  SCIENCE: 'lab-practical',
  COMMERCIAL: 'class-whiteboard',
  HUMANITIES: 'class-map-of-nigeria',
};

export default async function AcademicsPage() {
  const lite = await isLiteRequest();
  return (
    <>
      <PageHero
        aside={
          <PhotoSlider
            label="Learning at the school"
            lite={lite}
            slides={buildSlides(
              [
                { key: 'class-physics', caption: 'Physics with the senior science class' },
                { key: 'lab-science', caption: 'The science laboratory' },
                { key: 'ict-laptops', caption: 'Coding in the ICT suite' },
                { key: 'library-stacks', caption: 'The library' },
                { key: 'class-seated', caption: 'A junior class at work' },
              ],
              { sizes: '(min-width: 1024px) 40vw, 100vw', lite, priority: true },
            )}
          />
        }
        eyebrow="Academics"
        title="A broad start, then a clear path"
        actions={
          <>
            <IntentLink href="/admissions/apply" className={buttonClasses('primary', 'lg')}>
              Apply for admission <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </IntentLink>
            <IntentLink
              href="/academics/results"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              See our exam results
            </IntentLink>
            <IntentLink
              href="#assessment"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              How we assess
            </IntentLink>
          </>
        }
      >
        <p>
          We follow the Nigerian national curriculum for the 6-3-3-4 system. Three junior years
          build strong foundations for the Basic Education Certificate Examination. Three senior
          years prepare students for WASSCE and NECO in the stream that suits them.
        </p>
      </PageHero>

      <Section labelledBy="junior-heading" className="mt-8">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <Card holo className="flex flex-col gap-4">
            <Badge tone="accent">JSS 1 to JSS 3</Badge>
            <h2 id="junior-heading" className="text-headline text-fg">
              Junior secondary
            </h2>
            <p className="text-muted">
              Every junior student takes the same broad programme, including coding and robotics
              from JSS 1, and sits the BECE at the end of JSS 3.
            </p>
          </Card>
          <Card>
            <h3 className="text-fg mb-4 flex items-center gap-2 font-semibold">
              <BookOpen aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />{' '}
              Subjects
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {JUNIOR_SUBJECTS.map((subject) => (
                <li key={subject} className="bg-glass-strong text-fg rounded-md px-3 py-2 text-sm">
                  {subject}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Section>

      <Section labelledBy="streams-heading" className="mt-24">
        <SectionHeading
          id="streams-heading"
          eyebrow="SSS 1 to SSS 3"
          title="Senior secondary streams"
        >
          Every senior student takes English Language, Mathematics and Civic Education, plus the
          subjects of their stream.
        </SectionHeading>
        <div className="grid gap-4 md:grid-cols-3">
          {STREAMS.map((stream) => {
            const Icon = STREAM_ICON[stream.key];
            return (
              <Card key={stream.key} padded={false} className="flex flex-col overflow-hidden">
                <PhotoFrame
                  photoKey={STREAM_PHOTO[stream.key]}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  lite={lite}
                  className="aspect-[16/10] rounded-none"
                />
                <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
                  <span className="bg-accent-soft text-accent-text grid size-11 place-items-center rounded-md">
                    <Icon aria-hidden size={24} strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="text-title text-fg">{stream.name}</h3>
                    <p className="text-muted mt-1">{stream.summary}</p>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {stream.subjects.map((subject) => (
                      <li key={subject}>
                        <Badge tone="neutral">{subject}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            );
          })}
        </div>
      </Section>

      <Section labelledBy="assessment-heading" id="assessment" className="mt-24 scroll-mt-28">
        <SectionHeading
          id="assessment-heading"
          eyebrow="Assessment"
          title="How every term is graded"
        >
          Two continuous-assessment tests and an end-of-term examination. Report cards are published
          on the student portal.
        </SectionHeading>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <Card className="flex flex-col gap-4">
            <h3 className="text-fg flex items-center gap-2 font-semibold">
              <Landmark aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />{' '}
              Score breakdown
            </h3>
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                { label: 'Test 1', value: SCORE_LIMITS.ca1 },
                { label: 'Test 2', value: SCORE_LIMITS.ca2 },
                { label: 'Exam', value: SCORE_LIMITS.exam },
              ].map((item) => (
                <div key={item.label} className="bg-glass-strong rounded-md p-3">
                  <dt className="text-muted text-sm">{item.label}</dt>
                  <dd className="text-fg text-2xl font-bold tabular-nums">{item.value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-muted text-sm">
              Totals are out of 100. Class positions use the average across all subjects.
            </p>
          </Card>
          <div className="glass overflow-x-auto rounded-lg">
            <table className="w-full text-left text-sm">
              <caption className="text-fg px-5 pt-5 text-left font-semibold">
                WAEC nine-point grading scale
              </caption>
              <thead>
                <tr className="border-line border-b">
                  <th scope="col" className="text-subtle px-5 py-3 font-semibold">
                    Grade
                  </th>
                  <th scope="col" className="text-subtle px-5 py-3 font-semibold">
                    Score
                  </th>
                  <th scope="col" className="text-subtle px-5 py-3 font-semibold">
                    Meaning
                  </th>
                </tr>
              </thead>
              <tbody>
                {GRADE_SCALE.map((band, index) => {
                  const upper = index === 0 ? 100 : (GRADE_SCALE[index - 1]?.min ?? 100) - 1;
                  return (
                    <tr key={band.grade} className="border-line border-b last:border-b-0">
                      <td className="text-fg px-5 py-2.5 font-semibold">{band.grade}</td>
                      <td className="text-muted px-5 py-2.5 tabular-nums">
                        {band.min} to {upper}
                      </td>
                      <td className="text-muted px-5 py-2.5">{band.remark}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Section>
    </>
  );
}
