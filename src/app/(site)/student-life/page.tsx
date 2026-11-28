import type { Metadata } from 'next';
import { ArrowRight, Building2, Shield, Sparkles } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink } from '@/components/site/intent-link';
import { PhotoSlider } from '@/components/site/photo-slider';
import { buildSlides } from '@/components/site/photo-slides';
import { buttonClasses } from '@/components/ui/button';
import { Card, Section } from '@/components/ui/surface';
import { CLUBS, FACILITIES, HOUSES } from '@/content/site';
import { isLiteRequest } from '@/server/low-data';

export const metadata: Metadata = {
  title: 'Student life',
  description: 'Clubs, houses, sport and the facilities students use every day.',
};

export default async function StudentLifePage() {
  const lite = await isLiteRequest();
  return (
    <>
      <PageHero
        eyebrow="Student life"
        title="Beyond the classroom, every afternoon"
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
            slides={buildSlides(
              [
                { key: 'sports-tug-of-war', caption: 'Tug of war on sports day' },
                { key: 'culture-dancers', caption: 'Cultural day dancers' },
                { key: 'sports-relay', caption: 'The house relay' },
                { key: 'prize-trophies', caption: 'Trophies for the winning houses' },
                { key: 'sports-march-past', caption: 'Rehearsing the march past' },
              ],
              { sizes: '(min-width: 1024px) 40vw, 100vw', lite, priority: true },
            )}
          />
        }
      >
        <p>
          Every student joins a house, a club and a service project. Afternoons are for robotics,
          debate, drama, music and sport.
        </p>
      </PageHero>

      <Section labelledBy="clubs-heading" className="mt-8">
        <SectionHeading id="clubs-heading" eyebrow="Clubs and societies" title="Find your people" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CLUBS.map((club) => (
            <li key={club.name}>
              <Card className="flex h-full flex-col gap-2">
                <Sparkles aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />
                <h3 className="text-fg font-semibold">{club.name}</h3>
                <p className="text-muted text-sm">{club.detail}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="houses-heading" className="mt-24">
        <SectionHeading
          id="houses-heading"
          eyebrow="The house system"
          title="Four houses, one school"
        >
          Houses compete in sport, academics and service across the year. The house cup is presented
          at the end-of-year concert.
        </SectionHeading>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOUSES.map((house) => (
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
        <SectionHeading id="facilities-heading" eyebrow="Facilities" title="Built for learning" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FACILITIES.map((facility) => (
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
