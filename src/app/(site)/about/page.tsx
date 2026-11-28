import type { Metadata } from 'next';
import { ArrowRight, Quote } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { CampusTour } from '@/components/site/campus-tour';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { buildSlides } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card, Section } from '@/components/ui/surface';
import { LEADERSHIP, MILESTONES, VALUES } from '@/content/site';
import { initials } from '@/lib/utils';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = {
  title: 'About us',
  description: 'Our history, values and leadership team.',
};

export default async function AboutPage() {
  const [school, lite] = await Promise.all([getSchoolProfile(), isLiteRequest()]);

  return (
    <>
      <PageHero
        eyebrow={`About ${school.shortName}`}
        title={`Founded ${school.foundedYear}. Still learning every day.`}
        actions={
          <>
            <IntentLink href="/contact?topic=VISIT" className={buttonClasses('primary', 'lg')}>
              Visit the school <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </IntentLink>
            <IntentLink
              href="/academics"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              How we teach
            </IntentLink>
          </>
        }
        aside={
          <PhotoSlider
            label="Around the school"
            lite={lite}
            slides={buildSlides(
              [
                { key: 'campus-field', caption: 'The school field and classroom blocks' },
                { key: 'assembly', caption: 'Morning assembly' },
                { key: 'school-hall', caption: 'A visiting speaker in the school hall' },
                { key: 'library-study-room', caption: 'The quiet study room' },
                { key: 'campus-buildings', caption: 'Across the playing field' },
              ],
              { sizes: '(min-width: 1024px) 40vw, 100vw', lite, priority: true },
            )}
          />
        }
      >
        <p>
          {school.schoolName} began with 46 students in a converted family home in Lekki. Today we
          teach {school.studentCount} students from JSS 1 to SSS 3, with the same belief we started
          with: every child can do remarkable things when they are known, stretched and supported.
        </p>
      </PageHero>

      <Section labelledBy="principal-heading" className="mt-12">
        <Card holo className="grid gap-8 rounded-xl p-8 sm:p-10 md:grid-cols-[auto_1fr]">
          <span className="bg-gold-soft text-gold grid size-16 place-items-center rounded-full">
            <Quote aria-hidden size={24} strokeWidth={1.75} />
          </span>
          <div className="flex flex-col gap-4">
            <h2 id="principal-heading" className="text-title text-fg">
              A welcome from the principal
            </h2>
            <div className="prose-school text-muted max-w-3xl">
              <p>
                Choosing a secondary school is one of the most important decisions a family makes.
                Our promise is simple: your child will be taught well, treated fairly and challenged
                to become the best version of themselves.
              </p>
              <p>
                We are proud of our examination results, but prouder of the young people behind
                them: students who lead clubs, mentor younger pupils and serve their community. I
                look forward to welcoming you.
              </p>
            </div>
            <p className="text-fg font-semibold">
              {school.principalName}
              <span className="text-subtle block text-sm font-normal">Principal</span>
            </p>
          </div>
        </Card>
      </Section>

      <Section labelledBy="values-heading" className="mt-24">
        <SectionHeading id="values-heading" eyebrow="What we stand for" title={school.motto} />
        <div className="grid gap-4 md:grid-cols-3">
          {VALUES.map((value) => (
            <Card key={value.title} className="flex flex-col gap-2">
              <h3 className="text-fg text-lg font-semibold">{value.title}</h3>
              <p className="text-muted">{value.body}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section labelledBy="history-heading" className="mt-24">
        <SectionHeading id="history-heading" eyebrow="Our story" title="Milestones" />
        <ol className="border-line relative ml-3 flex flex-col gap-6 border-l pl-8">
          {MILESTONES.map((milestone) => (
            <li key={milestone.year} className="relative">
              <span
                aria-hidden
                className="bg-accent ring-canvas absolute top-1.5 -left-[2.4rem] size-3 rounded-full ring-4"
              />
              <p className="text-accent-text text-sm font-semibold tabular-nums">
                {milestone.year}
              </p>
              <p className="text-fg">{milestone.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <CampusTour className="mt-24" />

      <Section labelledBy="leaders-heading" className="mt-24">
        <SectionHeading id="leaders-heading" eyebrow="Leadership" title="The team you will meet" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LEADERSHIP.map((person) => {
            const [first = '', ...rest] = person.name.replace(/^(Mr|Mrs|Ms|Dr)\.\s/, '').split(' ');
            return (
              <li key={person.name}>
                <Card className="flex h-full flex-col gap-3">
                  <span className="bg-accent-soft text-accent-text grid size-14 place-items-center rounded-full text-lg font-bold">
                    {initials(first, rest.join(' '))}
                  </span>
                  <div>
                    <h3 className="text-fg font-semibold">{person.name}</h3>
                    <Badge tone="neutral" className="mt-1">
                      {person.role}
                    </Badge>
                  </div>
                  <p className="text-muted text-sm">{person.bio}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
