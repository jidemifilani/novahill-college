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
import { EventRow, NewsCard, SectionHeading } from '@/components/site/blocks';
import { IntentLink, PrefetchNext } from '@/components/site/intent-link';
import { HomeGallery } from '@/components/site/home-gallery';
import { JsonLd } from '@/components/site/json-ld';
import { PhotoSlider } from '@/components/site/photo-slider';
import { slidesFromContent } from '@/components/site/photo-slides';
import { Testimonials } from '@/components/site/testimonials';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow, FRAME, Section, Stat } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { serverEnv } from '@/lib/env';
import { cn, formatNumber } from '@/lib/utils';
import { latestNews, upcomingEvents } from '@/server/content-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

export default async function HomePage() {
  const [school, news, events, lite, page, about] = await Promise.all([
    getSchoolProfile(),
    latestNews(3),
    upcomingEvents(4),
    isLiteRequest(),
    getPageContent('home'),
    getPageContent('about'),
  ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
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
      {/* Full screen: the photos run edge to edge and up behind the floating header.
          Chrome ignores a photo that fills the screen when timing the largest paint
          (LCP), so the headline is what counts: its card moves in already visible. */}
      <div className="-mt-(--site-header-h)">
        <PhotoSlider
          label="School life in pictures"
          variant="hero"
          lite={lite}
          slides={slidesFromContent(page.hero.slides, images, {
            sizes: '100vw',
            lite,
            priority: true,
          })}
        >
          <div
            className={cn(
              FRAME,
              'relative z-10 flex h-full min-h-[inherit] items-end pt-[calc(var(--site-header-h)+12rem)] pb-24 sm:pb-28 lg:items-center lg:pt-[calc(var(--site-header-h)+2rem)]',
            )}
          >
            <div className="glass-strong bg-canvas/90 rise-move flex max-w-xl flex-col gap-4 rounded-xl p-6 sm:p-8">
              <Eyebrow>
                {school.admissionsOpen
                  ? `Admissions open for ${school.admissionsSession}`
                  : 'Secondary school · JSS 1 to SSS 3'}
              </Eyebrow>
              <h1 className="text-fg text-[clamp(2.25rem,1.5rem+3vw,3.75rem)] leading-[1.06] font-bold tracking-tight">
                {t(page.hero.title)}
              </h1>
              <p className="text-muted text-lg leading-relaxed">{t(page.hero.intro)}</p>
              <div className="flex flex-wrap items-center gap-3">
                <IntentLink href="/admissions/apply" className={buttonClasses('primary', 'lg')}>
                  {t(page.hero.primaryLabel)}{' '}
                  <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
                </IntentLink>
                <IntentLink
                  href="/contact?topic=VISIT"
                  className="text-accent-text inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold underline-offset-4 hover:underline"
                >
                  {t(page.hero.secondaryLabel)}
                </IntentLink>
              </div>
              <div className="border-line grid grid-cols-3 gap-3 border-t pt-4">
                <Stat label="WAEC credits" value={`${school.waecCreditRate}%`} />
                <Stat label="Students" value={formatNumber(school.studentCount)} />
                <Stat label="Per teacher" value={ratio ? `1:${ratio}` : '-'} />
              </div>
            </div>
          </div>
        </PhotoSlider>
      </div>

      <Section labelledBy="why-heading" className="mt-10">
        <SectionHeading id="why-heading" eyebrow={t(page.why.eyebrow)} title={t(page.why.title)} />
        <div className="grid grid-flow-dense auto-rows-[minmax(11rem,auto)] gap-4 md:grid-cols-4">
          <Card holo className="flex flex-col justify-between gap-6 md:col-span-2 md:row-span-2">
            <div className="flex flex-col gap-3">
              <span className="bg-gold-soft text-gold grid size-11 place-items-center rounded-md">
                <Trophy aria-hidden size={24} strokeWidth={1.75} />
              </span>
              <h3 className="text-title text-fg">{t(page.why.resultsTitle)}</h3>
              <p className="text-muted">{t(page.why.resultsBody)}</p>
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
            <h3 className="text-fg text-lg font-semibold">{t(page.why.streamsTitle)}</h3>
            <p className="text-muted text-[0.9375rem]">{t(page.why.streamsBody)}</p>
            <Link
              href="/academics"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              {t(page.why.streamsLink)} <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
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
            <h3 className="text-fg text-lg font-semibold">{t(page.why.portalTitle)}</h3>
            <p className="text-muted text-[0.9375rem]">{t(page.why.portalBody)}</p>
            <Link
              href="/portal/login"
              className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              {t(page.why.portalLink)} <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </Card>
        </div>
      </Section>

      <Section labelledBy="news-heading" className="mt-24">
        <SectionHeading
          id="news-heading"
          eyebrow={t(page.news.eyebrow)}
          title={t(page.news.title)}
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

      <HomeGallery
        lite={lite}
        className="mt-24"
        eyebrow={t(page.pictures.eyebrow)}
        title={t(page.pictures.title)}
      />

      <Section labelledBy="calendar-heading" className="mt-24">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <SectionHeading
              id="calendar-heading"
              eyebrow={t(page.calendar.eyebrow)}
              title={t(page.calendar.title)}
            >
              {t(page.calendar.intro)}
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
        <SectionHeading id="values-heading" eyebrow={t(page.values.eyebrow)} title={school.motto} />
        <RevealGroup as="div" className="grid gap-4 md:grid-cols-3">
          {about.values.items.map((value, index) => (
            <RevealItem as="div" key={`${index}-${value.title}`}>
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
              {school.admissionsOpen ? t(page.cta.openTitle) : t(page.cta.closedTitle)}
            </h2>
            <p className="text-muted">{t(page.cta.body)}</p>
          </div>
          <IntentLink href="/admissions" className={buttonClasses('primary', 'lg')}>
            {t(page.cta.buttonLabel)} <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
          </IntentLink>
        </Card>
      </Section>
    </>
  );
}
