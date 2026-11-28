import type { Metadata } from 'next';
import { ArrowRight, Building2, Shield, Sparkles } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { slidesFromContent } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { Card, Section } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

export const metadata: Metadata = {
  title: 'Student life',
  description: 'Clubs, houses, sport and the facilities students use every day.',
};

/** Edited under Website → Pages → Student life. */
export default async function StudentLifePage() {
  const [lite, school, page] = await Promise.all([
    isLiteRequest(),
    getSchoolProfile(),
    getPageContent('studentLife'),
  ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
  return (
    <>
      <PageHero
        eyebrow={t(page.hero.eyebrow)}
        title={t(page.hero.title)}
        actions={
          <>
            <IntentLink href="/events" className={buttonClasses('primary', 'lg')}>
              See what is coming up <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </IntentLink>
            <IntentLink
              href="/gallery"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              Browse the photo gallery
            </IntentLink>
            <IntentLink
              href="/news"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              Read recent stories
            </IntentLink>
          </>
        }
        aside={
          <PhotoSlider
            label="Sport and culture"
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

      <Section labelledBy="clubs-heading" className="mt-8">
        <SectionHeading
          id="clubs-heading"
          eyebrow={t(page.clubs.eyebrow)}
          title={t(page.clubs.title)}
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {page.clubs.items.map((club, index) => (
            <li key={`${index}-${club.name}`}>
              <Card className="flex h-full flex-col gap-2">
                <Sparkles aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />
                <h3 className="text-fg font-semibold">{t(club.name)}</h3>
                <p className="text-muted text-sm">{t(club.detail)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="houses-heading" className="mt-24">
        <SectionHeading
          id="houses-heading"
          eyebrow={t(page.houses.eyebrow)}
          title={t(page.houses.title)}
        >
          {t(page.houses.intro)}
        </SectionHeading>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {page.houses.items.map((house) => (
            <li key={house.name}>
              <Card holo className="flex h-full flex-col gap-2">
                <Shield aria-hidden size={24} strokeWidth={1.75} className="text-gold" />
                <h3 className="text-title text-fg">{house.name}</h3>
                <p className="text-muted text-sm italic">“{house.motto}”</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="facilities-heading" className="mt-24">
        <SectionHeading
          id="facilities-heading"
          eyebrow={t(page.facilities.eyebrow)}
          title={t(page.facilities.title)}
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {page.facilities.items.map((facility) => (
            <li key={facility.name}>
              <Card className="flex h-full gap-4">
                <Building2
                  aria-hidden
                  size={24}
                  strokeWidth={1.75}
                  className="text-accent-text shrink-0"
                />
                <div>
                  <h3 className="text-fg font-semibold">{facility.name}</h3>
                  <p className="text-muted text-sm">{facility.detail}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
