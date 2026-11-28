import type { Metadata } from 'next';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Calculator,
  FlaskConical,
  Landmark,
  Scale,
} from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { ContentPhoto, slidesFromContent } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card, Section } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { GRADE_SCALE, SCORE_LIMITS } from '@/lib/grading';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

export const metadata: Metadata = {
  title: 'Academics',
  description: 'Junior and senior secondary curriculum, streams, examinations and assessment.',
};

// Streams take their icon by position: first, second, third, fourth.
const STREAM_ICONS = [FlaskConical, Calculator, Scale, BookText] as const;

/** Edited under Website → Pages → Academics; the grading rules stay in code. */
export default async function AcademicsPage() {
  const [lite, school, page] = await Promise.all([
    isLiteRequest(),
    getSchoolProfile(),
    getPageContent('academics'),
  ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
  return (
    <>
      <PageHero
        aside={
          <PhotoSlider
            label="Learning at the school"
            lite={lite}
            slides={slidesFromContent(page.hero.slides, images, {
              sizes: '(min-width: 1024px) 40vw, 100vw',
              lite,
              priority: true,
            })}
          />
        }
        eyebrow={t(page.hero.eyebrow)}
        title={t(page.hero.title)}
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
        <p>{t(page.hero.intro)}</p>
      </PageHero>

      <Section labelledBy="junior-heading" className="mt-8">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <Card holo className="flex flex-col gap-4">
            <Badge tone="accent">{t(page.junior.badge)}</Badge>
            <h2 id="junior-heading" className="text-headline text-fg">
              {t(page.junior.title)}
            </h2>
            <p className="text-muted">{t(page.junior.intro)}</p>
          </Card>
          <Card>
            <h3 className="text-fg mb-4 flex items-center gap-2 font-semibold">
              <BookOpen aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />{' '}
              Subjects
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {page.junior.subjects.map((subject) => (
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
          eyebrow={t(page.streams.eyebrow)}
          title={t(page.streams.title)}
        >
          {t(page.streams.intro)}
        </SectionHeading>
        <div className="grid gap-4 md:grid-cols-3">
          {page.streams.items.map((stream, index) => {
            const Icon = STREAM_ICONS[index % STREAM_ICONS.length] ?? FlaskConical;
            return (
              <Card
                key={`${index}-${stream.name}`}
                padded={false}
                className="flex flex-col overflow-hidden"
              >
                <ContentPhoto
                  image={images.get(stream.photo)}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  lite={lite}
                  className="aspect-[16/10] rounded-none"
                />
                <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
                  <span className="bg-accent-soft text-accent-text grid size-11 place-items-center rounded-md">
                    <Icon aria-hidden size={24} strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="text-title text-fg">{t(stream.name)}</h3>
                    <p className="text-muted mt-1">{t(stream.summary)}</p>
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
          eyebrow={t(page.assessment.eyebrow)}
          title={t(page.assessment.title)}
        >
          {t(page.assessment.intro)}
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
