import type { Metadata } from 'next';
import { ArrowRight, Quote } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { CampusTour } from '@/components/site/campus-tour';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { slidesFromContent } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { ServerImage } from '@/components/ui/server-image';
import { Badge, Card, Section } from '@/components/ui/surface';
import { fillTokens, paragraphsOf } from '@/lib/content/fields';
import { imageQuality } from '@/lib/low-data';
import { initials } from '@/lib/utils';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

export const metadata: Metadata = {
  title: 'About us',
  description: 'Our history, values and leadership team.',
};

/** Every word and picture here is edited under Website → Pages → About. */
export default async function AboutPage() {
  const [school, lite, page] = await Promise.all([
    getSchoolProfile(),
    isLiteRequest(),
    getPageContent('about'),
  ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
  const principalPhoto = page.principal.photo ? images.get(page.principal.photo) : undefined;

  return (
    <>
      <PageHero
        eyebrow={t(page.hero.eyebrow)}
        title={t(page.hero.title)}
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
            slides={slidesFromContent(page.hero.slides, images, {
              sizes: '(min-width: 1024px) 40vw, 100vw',
              lite,
              priority: true,
            })}
          />
        }
      >
        <p>{t(page.hero.intro)}</p>
      </PageHero>

      <Section labelledBy="principal-heading" className="mt-12">
        <Card holo className="grid gap-8 rounded-xl p-8 sm:p-10 md:grid-cols-[auto_1fr]">
          {principalPhoto ? (
            <ServerImage
              src={principalPhoto.src}
              alt={principalPhoto.alt}
              width={principalPhoto.width}
              height={principalPhoto.height}
              sizes="160px"
              quality={imageQuality(lite)}
              className="size-32 rounded-full object-cover sm:size-40"
            />
          ) : (
            <span className="bg-gold-soft text-gold grid size-16 place-items-center rounded-full">
              <Quote aria-hidden size={24} strokeWidth={1.75} />
            </span>
          )}
          <div className="flex flex-col gap-4">
            <h2 id="principal-heading" className="text-title text-fg">
              {t(page.principal.title)}
            </h2>
            <div className="prose-school text-muted max-w-3xl">
              {paragraphsOf(t(page.principal.message)).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <p className="text-fg font-semibold">
              {school.principalName}
              <span className="text-subtle block text-sm font-normal">
                {t(page.principal.role)}
              </span>
            </p>
          </div>
        </Card>
      </Section>

      <Section labelledBy="values-heading" className="mt-24">
        <SectionHeading id="values-heading" eyebrow={t(page.values.eyebrow)} title={school.motto} />
        <div className="grid gap-4 md:grid-cols-3">
          {page.values.items.map((value, index) => (
            <Card key={`${index}-${value.title}`} className="flex flex-col gap-2">
              <h3 className="text-fg text-lg font-semibold">{t(value.title)}</h3>
              <p className="text-muted">{t(value.body)}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section labelledBy="history-heading" className="mt-24">
        <SectionHeading
          id="history-heading"
          eyebrow={t(page.milestones.eyebrow)}
          title={t(page.milestones.title)}
        />
        <ol className="border-line relative ml-3 flex flex-col gap-6 border-l pl-8">
          {page.milestones.items.map((milestone, index) => (
            <li key={`${index}-${milestone.year}`} className="relative">
              <span
                aria-hidden
                className="bg-accent ring-canvas absolute top-1.5 -left-[2.4rem] size-3 rounded-full ring-4"
              />
              <p className="text-accent-text text-sm font-semibold tabular-nums">
                {milestone.year}
              </p>
              <p className="text-fg">{t(milestone.text)}</p>
            </li>
          ))}
        </ol>
      </Section>

      <CampusTour className="mt-24" />

      {page.leadership.items.length > 0 ? (
        <Section labelledBy="leaders-heading" className="mt-24">
          <SectionHeading
            id="leaders-heading"
            eyebrow={t(page.leadership.eyebrow)}
            title={t(page.leadership.title)}
          />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {page.leadership.items.map((person, index) => {
              const [first = '', ...rest] = person.name
                .replace(/^(Mr|Mrs|Ms|Dr)\.?\s/, '')
                .split(' ');
              const portrait = person.photo ? images.get(person.photo) : undefined;
              return (
                <li key={`${index}-${person.name}`}>
                  <Card className="flex h-full flex-col gap-3">
                    {portrait ? (
                      <ServerImage
                        src={portrait.src}
                        alt={portrait.alt}
                        width={portrait.width}
                        height={portrait.height}
                        sizes="56px"
                        quality={imageQuality(lite)}
                        className="size-14 rounded-full object-cover"
                      />
                    ) : (
                      <span className="bg-accent-soft text-accent-text grid size-14 place-items-center rounded-full text-lg font-bold">
                        {initials(first, rest.join(' '))}
                      </span>
                    )}
                    <div>
                      <h3 className="text-fg font-semibold">{person.name}</h3>
                      <Badge tone="neutral" className="mt-1">
                        {person.role}
                      </Badge>
                    </div>
                    <p className="text-muted text-sm">{t(person.bio)}</p>
                  </Card>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
