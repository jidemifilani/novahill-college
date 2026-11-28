import {
  ArrowRight,
  Atom,
  BookOpenCheck,
  CalendarDays,
  GraduationCap,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';

import { RevealGroup, RevealItem } from '@/components/motion/reveal';
import { EventRow, NewsCard, PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink, PrefetchNext } from '@/components/site/intent-link';
import { JsonLd } from '@/components/site/json-ld';
import { Testimonials } from '@/components/site/testimonials';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { HoloArt } from '@/components/ui/holo-art';
import { Badge, Card, Section, Stat } from '@/components/ui/surface';
import { VALUES } from '@/content/site';
import { serverEnv } from '@/lib/env';
import { formatNumber } from '@/lib/utils';
import { latestNews, upcomingEvents } from '@/server/content-service';
import { getSchoolProfile } from '@/server/settings-service';

export default async function HomePage() {
  const [school, news, events] = await Promise.all([
    getSchoolProfile(),
    latestNews(3),
    upcomingEvents(4),
  ]);
  const ratio =
    school.teacherCount > 0 ? Math.round(school.studentCount / school.teacherCount) : null;
  const nextEvent = events[0];

  const base = serverEnv.APP_URL.replace(/\/$/, '');

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'HighSchool',
          name: school.schoolName,
          alternateName: school.shortName,
          slogan: school.motto,
          url: base,
          logo: `${base}/icon.svg`,
          image: `${base}/opengraph-image`,
          telephone: school.phone,
          email: school.email,
          foundingDate: String(school.foundedYear),
          address: {
            '@type': 'PostalAddress',
            streetAddress: school.address,
            addressLocality: 'Lagos',
            addressRegion: 'Lagos',
            addressCountry: 'NG',
          },
          numberOfStudents: school.studentCount,
        }}
      />
      <PrefetchNext href="/admissions/apply" />
      <PageHero
        eyebrow={
          school.admissionsOpen
            ? `Admissions open for ${school.admissionsSession}`
            : 'Secondary school · JSS 1 to SSS 3'
        }
        title="Where curious minds grow into confident leaders"
        actions={
          <>
            <IntentLink href="/admissions/apply" className={buttonClasses('primary', 'lg')}>
              Apply for admission <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </IntentLink>
            <IntentLink
              href="/contact?topic=VISIT"
              className="text-accent-text inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold underline-offset-4 hover:underline"
            >
              Book a school tour
            </IntentLink>
          </>
        }
        aside={
          <Card holo padded={false} className="relative overflow-hidden rounded-xl">
            <div className="aspect-[4/3]">
              <HoloArt seed={`${school.schoolName}-hero`} density={22} />
            </div>
            <div className="glass-strong bg-canvas/85 absolute right-4 bottom-4 left-4 grid grid-cols-3 gap-3 rounded-lg p-4">
              <Stat label="WAEC credits" value={`${school.waecCreditRate}%`} />
              <Stat label="Students" value={formatNumber(school.studentCount)} />
              <Stat label="Per teacher" value={ratio ? `1:${ratio}` : '-'} />
            </div>
          </Card>
        }
      >
        <p>
          {school.schoolName} is a co-educational day secondary school in Lagos. For over{' '}
          {new Date().getFullYear() - school.foundedYear} years we have paired strong Nigerian
          curriculum teaching with science, technology and the arts, so students leave ready for
          university and for life.
        </p>
      </PageHero>

      <Section labelledBy="why-heading" className="mt-10">
        <SectionHeading
          id="why-heading"
          eyebrow="Why families choose us"
          title="A school that measures what matters"
        />
        <div className="grid grid-flow-dense auto-rows-[minmax(11rem,auto)] gap-4 md:grid-cols-4">
          <Card holo className="flex flex-col justify-between gap-6 md:col-span-2 md:row-span-2">
            <div className="flex flex-col gap-3">
              <span className="bg-gold-soft text-gold grid size-11 place-items-center rounded-md">
                <Trophy aria-hidden size={24} strokeWidth={1.75} />
              </span>
              <h3 className="text-title text-fg">Results that open university doors</h3>
              <p className="text-muted">
                {school.waecCreditRate}% of our most recent WASSCE candidates earned five or more
                credits including English Language and Mathematics.
              </p>
            </div>
            <p className="text-fg text-[clamp(3.5rem,2.5rem+4vw,6rem)] leading-none font-bold tracking-tight tabular-nums">
              {school.waecCreditRate}
              <span className="text-gold">%</span>
            </p>
          </Card>
          <Card className="flex flex-col gap-3 md:col-span-2">
            <span className="bg-accent-soft text-accent-text grid size-11 place-items-center rounded-md">
              <Atom aria-hidden size={24} strokeWidth={1.75} />
            </span>
            <h3 className="text-fg text-lg font-semibold">Three senior streams</h3>
            <p className="text-muted text-[0.9375rem]">
              Science, Commercial and Humanities from SSS 1, after a broad junior curriculum with
              coding and robotics.
            </p>
            <Link
              href="/academics"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              Explore academics <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </Card>
          <Card className="flex flex-col gap-2">
            <Users aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
            <Stat
              label="Students per teacher"
              value={ratio ? `${ratio}` : '-'}
              hint="Small classes, known by name"
            />
          </Card>
          <Card className="flex flex-col gap-2">
            <BookOpenCheck aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
            <Stat
              label="Clubs and societies"
              value={school.clubCount}
              hint="From robotics to drama"
            />
          </Card>
          <Card className="flex flex-col gap-3 md:col-span-2">
            <span className="text-subtle inline-flex items-center gap-2 text-sm font-medium">
              <CalendarDays aria-hidden size={16} strokeWidth={1.75} /> Coming up next
            </span>
            {nextEvent ? (
              <>
                <h3 className="text-fg text-lg font-semibold">{nextEvent.title}</h3>
                <p className="text-muted text-[0.9375rem]">{nextEvent.summary}</p>
                <Link
                  href="/events"
                  className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
                >
                  See the full calendar <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                </Link>
              </>
            ) : (
              <p className="text-muted">The calendar for next term will be published soon.</p>
            )}
          </Card>
          <Card className="flex flex-col gap-3 md:col-span-2">
            <span className="bg-accent-soft text-accent-text grid size-11 place-items-center rounded-md">
              <GraduationCap aria-hidden size={24} strokeWidth={1.75} />
            </span>
            <h3 className="text-fg text-lg font-semibold">Results and notices online</h3>
            <p className="text-muted text-[0.9375rem]">
              Students sign in to the portal to see report cards as soon as each term is published.
            </p>
            <Link
              href="/portal/login"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              Open the student portal <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </Card>
        </div>
      </Section>

      <Section labelledBy="news-heading" className="mt-24">
        <SectionHeading
          id="news-heading"
          eyebrow="News"
          title="Life at the school this term"
          action={
            <Link href="/news" className={buttonClasses('secondary', 'sm')}>
              All news
            </Link>
          }
        />
        {news.length === 0 ? (
          <Card>
            <EmptyState icon={BookOpenCheck} title="No news yet">
              Stories from the classroom and the sports field will appear here.
            </EmptyState>
          </Card>
        ) : (
          <RevealGroup as="div" className="grid gap-4 md:grid-cols-3">
            {news.map((post) => (
              <RevealItem as="div" key={post.id} className="relative">
                <NewsCard post={post} />
              </RevealItem>
            ))}
          </RevealGroup>
        )}
      </Section>

      <Section labelledBy="calendar-heading" className="mt-24">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <SectionHeading id="calendar-heading" eyebrow="Calendar" title="Dates for your diary">
              Term dates, sports, parents&apos; meetings and admissions events.
            </SectionHeading>
            <Link href="/events" className={buttonClasses('secondary', 'md')}>
              Full calendar
            </Link>
          </div>
          {events.length === 0 ? (
            <Card>
              <EmptyState icon={CalendarDays} title="Nothing scheduled yet">
                Next term&apos;s dates will be published before the holiday.
              </EmptyState>
            </Card>
          ) : (
            <ul className="flex flex-col gap-3">
              {events.map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </ul>
          )}
        </div>
      </Section>

      <Section labelledBy="values-heading" className="mt-24">
        <SectionHeading id="values-heading" eyebrow="Our motto" title={school.motto} />
        <RevealGroup as="div" className="grid gap-4 md:grid-cols-3">
          {VALUES.map((value, index) => (
            <RevealItem as="div" key={value.title}>
              <Card className="flex h-full flex-col gap-2">
                <Badge tone={index === 1 ? 'gold' : 'accent'}>0{index + 1}</Badge>
                <h3 className="text-fg text-lg font-semibold">{value.title}</h3>
                <p className="text-muted text-[0.9375rem]">{value.body}</p>
              </Card>
            </RevealItem>
          ))}
        </RevealGroup>
      </Section>

      <Testimonials className="mt-24" />

      <Section className="mt-24">
        <Card
          holo
          className="flex flex-col items-start gap-5 rounded-xl p-8 sm:p-12 md:flex-row md:items-center md:justify-between"
        >
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 className="text-headline text-fg">
              {school.admissionsOpen
                ? `Applications for ${school.admissionsSession} are open`
                : 'Join the waiting list'}
            </h2>
            <p className="text-muted">
              Apply online in about ten minutes and track every step with your reference number.
            </p>
          </div>
          <IntentLink href="/admissions" className={buttonClasses('primary', 'lg')}>
            How admission works <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
          </IntentLink>
        </Card>
      </Section>
    </>
  );
}
