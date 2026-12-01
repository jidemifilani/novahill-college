import {
  ArrowRight,
  Atom,
  CalendarDays,
  GraduationCap,
  Quote,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { EventRow, NewsCard, SectionHeading } from '@/components/site/blocks';
import { IntentLink, PrefetchNext } from '@/components/site/intent-link';
import { JsonLd } from '@/components/site/json-ld';
import { PhotoSlider } from '@/components/site/photo-slider';
import { slidesFromContent } from '@/components/site/photo-slides';
import { scrub, Story, StoryMarker, type StorySectionDef } from '@/components/site/story';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { ServerImage } from '@/components/ui/server-image';
import { Eyebrow, FRAME } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { serverEnv } from '@/lib/env';
import { imageQuality } from '@/lib/low-data';
import { cn, formatDate, formatNumber } from '@/lib/utils';
import { latestNews, upcomingEvents } from '@/server/content-service';
import { listPublishedAlbums } from '@/server/gallery-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { getContentSettings } from '@/server/site-settings';
import { listPublishedTestimonials } from '@/server/showcase-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

/**
 * The home page: one scroll story (CLAUDE.md section 12) in the Campus Bright
 * style. Hero -> why families choose us -> how admission works -> life in
 * pictures -> this term -> the motto -> families' words (when there are any)
 * -> admissions. Each section pins and the next slides over it; a sun-yellow
 * line runs down the left edge linking them (components/site/story.tsx).
 */

/** A section's label row with its bead on the story line. */
const StoryHeading = (props: Parameters<typeof SectionHeading>[0]) => (
  <div className="relative">
    <StoryMarker />
    <SectionHeading {...props} />
  </div>
);

const IconDisc = ({ icon: Icon, className }: { icon: LucideIcon; className?: string }) => (
  <span className={cn('grid size-12 place-items-center rounded-full', className)}>
    <Icon aria-hidden size={24} strokeWidth={1.75} />
  </span>
);

export default async function HomePage() {
  const [school, news, events, lite, page, about, admissions, albums, testimonials, settings] =
    await Promise.all([
      getSchoolProfile(),
      latestNews(3),
      upcomingEvents(4),
      isLiteRequest(),
      getPageContent('home'),
      getPageContent('about'),
      getPageContent('admissions'),
      listPublishedAlbums(),
      listPublishedTestimonials(3),
      getContentSettings(),
    ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
  const ratio =
    school.teacherCount > 0 ? Math.round(school.studentCount / school.teacherCount) : null;
  const base = serverEnv.APP_URL.replace(/\/$/, '');

  // The headline, with the chosen words on a sun-yellow marker.
  const headline = t(page.hero.title);
  const mark = page.hero.highlight?.trim() ?? '';
  const markAt = mark ? headline.indexOf(mark) : -1;
  const title =
    markAt < 0 ? (
      headline
    ) : (
      <>
        {headline.slice(0, markAt)}
        <span className="bg-sun text-on-sun mt-[0.14em] inline-block rounded-[0.18em] px-[0.12em] pb-[0.06em]">
          {mark}
        </span>
        {headline.slice(markAt + mark.length)}
      </>
    );

  // The big figure shows the rate, so the text under it need not start with it.
  const resultsBody = t(page.why.resultsBody).replace(
    new RegExp(`^\\s*${school.waecCreditRate}%\\s*`),
    '',
  );

  const albumTiles = albums.filter((album) => album.cover).slice(0, 3);
  const pictures =
    albumTiles.length > 0
      ? albumTiles.map((album) => ({
          key: album.id,
          href: `/gallery/${album.slug}`,
          src: `/files/${album.cover?.fileId}`,
          focus: undefined,
          alt: '',
          caption: album.title,
          credit: `${album.eventDate ? `${formatDate(album.eventDate)} · ` : ''}${album.photoCount} photo${album.photoCount === 1 ? '' : 's'}`,
        }))
      : page.pictures.photos.flatMap((item, position) => {
          const picture = images.get(item.image);
          return picture
            ? [
                {
                  key: `${position}-${item.image}`,
                  href: null,
                  src: picture.src,
                  focus: picture.focus,
                  alt: picture.alt,
                  caption: item.caption,
                  credit: picture.credit ?? '',
                },
              ]
            : [];
        });

  const stats = [
    { label: 'WASSCE candidates with five credits', value: `${school.waecCreditRate}%` },
    { label: 'Students, JSS 1 to SSS 3', value: formatNumber(school.studentCount) },
    { label: 'Students per teacher', value: ratio ? `1:${ratio}` : '-' },
    { label: 'Clubs and societies', value: formatNumber(school.clubCount) },
  ];
  const steps = admissions.steps.items;
  const whyFirst = settings.homeSections.find((item) => item.visible)?.key === 'why';

  const all: StorySectionDef[] = [
    {
      key: 'hero',
      as: 'div',
      bg: '--color-ink',
      content: (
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
              'relative z-10 flex h-full min-h-[inherit] items-end pt-[calc(var(--site-header-h)+5rem)] pb-40 scheme-dark sm:pb-44 lg:items-center lg:pt-[calc(var(--site-header-h)+3rem)] lg:pb-32',
            )}
          >
            {/* Moves in already visible: the headline is what counts as the
                largest paint (a screen-filling photo does not), so it never fades. */}
            <div className="rise-move flex max-w-4xl flex-col gap-6">
              <p className="bg-sun text-on-sun inline-flex items-center gap-2 self-start rounded-full px-4 py-2 text-sm font-bold">
                <CalendarDays aria-hidden size={16} strokeWidth={2} />
                {school.admissionsOpen
                  ? `Admissions open for ${school.admissionsSession}`
                  : 'Secondary school · JSS 1 to SSS 3'}
              </p>
              <h1 className="font-display text-fg text-[clamp(2.5rem,min(1.2rem+5.6vw,10.5svh),6.25rem)] leading-[0.98] font-extrabold tracking-[-0.04em]">
                {title}
              </h1>
              <p className="text-muted max-w-2xl text-lg leading-relaxed sm:text-xl">
                {t(page.hero.intro)}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <IntentLink href="/admissions/apply" className={buttonClasses('gold', 'lg')}>
                  {t(page.hero.primaryLabel)}
                  <ArrowRight aria-hidden size={20} strokeWidth={2} />
                </IntentLink>
                <IntentLink href="/contact?topic=VISIT" className={buttonClasses('paper', 'lg')}>
                  {t(page.hero.secondaryLabel)}
                </IntentLink>
              </div>
            </div>
          </div>
        </PhotoSlider>
      ),
    },
    {
      key: 'why',
      bg: '--color-canvas',
      labelledBy: 'why-heading',
      content: (
        <div className={cn(FRAME, 'pb-24', !whyFirst && 'pt-24')}>
          {/* Straight after the photo, the figures rise over its bottom edge. */}
          <ul
            className={cn(
              'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4',
              whyFirst ? '-translate-y-14' : 'mb-14',
            )}
          >
            {stats.map((stat, index) => (
              <li
                key={stat.label}
                className="bg-surface shadow-depth flex flex-col gap-1 rounded-lg p-5 sm:p-6"
                {...scrub(index)}
              >
                <span className="font-display text-accent-text text-[clamp(2rem,1.5rem+1.6vw,3rem)] leading-none font-extrabold tracking-tight tabular-nums">
                  {stat.value}
                </span>
                <span className="text-muted text-sm sm:text-[0.9375rem]">{stat.label}</span>
              </li>
            ))}
          </ul>
          <StoryHeading id="why-heading" eyebrow={t(page.why.eyebrow)} title={t(page.why.title)} />
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr] lg:grid-rows-2">
            <div
              className="bg-accent text-on-accent flex flex-col justify-between gap-10 rounded-xl p-8 sm:p-10 lg:row-span-2"
              {...scrub(0)}
            >
              <div className="flex flex-col gap-4">
                <IconDisc icon={Trophy} className="bg-on-accent/15" />
                <h3 className="text-title font-bold">{t(page.why.resultsTitle)}</h3>
              </div>
              <div className="flex flex-col gap-3">
                <p className="font-display text-[clamp(5rem,2.8rem+7vw,9.5rem)] leading-[0.85] font-extrabold tracking-[-0.05em] tabular-nums">
                  {school.waecCreditRate}%
                </p>
                <p className="max-w-md text-lg">{resultsBody}</p>
              </div>
            </div>
            <div
              className="scheme-sun bg-sun flex flex-col gap-3 rounded-xl p-8 sm:p-9"
              {...scrub(1)}
            >
              <IconDisc icon={Atom} className="bg-fg/10" />
              <h3 className="text-title text-fg font-bold">{t(page.why.streamsTitle)}</h3>
              <p className="text-muted">{t(page.why.streamsBody)}</p>
              <Link
                href="/academics"
                className="text-fg mt-auto inline-flex min-h-11 items-center gap-1.5 self-start font-bold underline decoration-2 underline-offset-4"
              >
                {t(page.why.streamsLink)}
                <ArrowRight aria-hidden size={16} strokeWidth={2} />
              </Link>
            </div>
            <div
              className="bg-canvas-raised flex flex-col gap-3 rounded-xl p-8 sm:p-9"
              {...scrub(2)}
            >
              <IconDisc icon={GraduationCap} className="bg-accent-soft text-accent-text" />
              <h3 className="text-title text-fg font-bold">{t(page.why.portalTitle)}</h3>
              <p className="text-muted">{t(page.why.portalBody)}</p>
              <Link
                href="/portal/login"
                className="text-accent-text mt-auto inline-flex min-h-11 items-center gap-1.5 self-start font-bold underline decoration-2 underline-offset-4"
              >
                {t(page.why.portalLink)}
                <ArrowRight aria-hidden size={16} strokeWidth={2} />
              </Link>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'how',
      bg: '--color-canvas-raised',
      labelledBy: 'how-heading',
      content: (
        <div className={cn(FRAME, 'py-24')}>
          <StoryHeading
            id="how-heading"
            eyebrow={t(admissions.steps.eyebrow ?? '')}
            title={t(admissions.steps.title)}
            action={
              <IntentLink href="/admissions" className={buttonClasses('secondary', 'sm')}>
                {t(page.cta.buttonLabel)} <ArrowRight aria-hidden size={16} strokeWidth={2} />
              </IntentLink>
            }
          />
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <li
                key={`${index}-${step.title}`}
                className="bg-surface shadow-depth flex flex-col gap-3 rounded-lg p-7"
                {...scrub(index)}
              >
                <span
                  aria-hidden
                  className={cn(
                    'font-display grid size-13 place-items-center rounded-full text-xl font-extrabold',
                    index === steps.length - 1 ? 'bg-sun text-on-sun' : 'bg-accent text-on-accent',
                  )}
                >
                  {index + 1}
                </span>
                <h3 className="text-fg text-lg font-bold">{t(step.title)}</h3>
                <p className="text-muted">{t(step.body)}</p>
              </li>
            ))}
          </ol>
        </div>
      ),
    },
    {
      key: 'pictures',
      bg: '--color-canvas',
      labelledBy: 'pictures-heading',
      content: (
        <div className={cn(FRAME, 'py-24')}>
          <StoryHeading
            id="pictures-heading"
            eyebrow={t(page.pictures.eyebrow ?? '')}
            title={t(page.pictures.title)}
            action={
              <IntentLink href="/gallery" className={buttonClasses('secondary', 'sm')}>
                See the gallery <ArrowRight aria-hidden size={16} strokeWidth={2} />
              </IntentLink>
            }
          />
          <div className="grid gap-4 md:grid-cols-[1.6fr_1fr] md:grid-rows-2">
            {pictures.map((item, position) => {
              const figure = (
                <>
                  <ServerImage
                    src={item.src}
                    alt={item.alt}
                    fill
                    sizes={
                      position === 0
                        ? '(min-width: 768px) 60vw, 100vw'
                        : '(min-width: 768px) 38vw, 100vw'
                    }
                    quality={imageQuality(lite)}
                    style={{ objectPosition: item.focus }}
                    className="ease-out-expo object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <span className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-1.5">
                    <span className="bg-paper text-ink font-display rounded-2xl px-4 py-2 text-base leading-snug font-bold shadow-md sm:text-lg">
                      {item.caption}
                    </span>
                    {item.credit ? (
                      <span className="bg-paper/90 text-ink rounded-full px-3 py-1 text-xs">
                        {item.credit}
                      </span>
                    ) : null}
                  </span>
                </>
              );
              const frame = cn(
                'group relative block h-full overflow-hidden rounded-xl',
                position === 0 ? 'min-h-[22rem] md:min-h-[34rem]' : 'min-h-[16rem]',
              );
              return (
                <div
                  key={item.key}
                  className={cn(position === 0 && 'md:row-span-2')}
                  {...scrub(position)}
                >
                  {item.href ? (
                    <IntentLink
                      href={item.href}
                      className={cn(
                        frame,
                        'focus-visible:ring-accent outline-none focus-visible:ring-2',
                      )}
                    >
                      {figure}
                    </IntentLink>
                  ) : (
                    <figure className={cn(frame, 'm-0')}>{figure}</figure>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      key: 'term',
      bg: '--color-canvas-raised',
      labelledBy: 'news-heading',
      content: (
        <div className={cn(FRAME, 'grid gap-14 py-24 lg:grid-cols-[1.7fr_1fr]')}>
          <div>
            <StoryHeading
              id="news-heading"
              eyebrow={t(page.news.eyebrow ?? '')}
              title={t(page.news.title)}
              action={
                <IntentLink href="/news" className={buttonClasses('secondary', 'sm')}>
                  All news
                </IntentLink>
              }
            />
            {news.length === 0 ? (
              <EmptyState icon={CalendarDays} title="No news yet">
                Stories from the classroom and the sports field will appear here.
              </EmptyState>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {news.map((post, index) => (
                  <div
                    key={post.id}
                    className={cn('relative', index === 0 && 'md:col-span-2')}
                    {...scrub(index)}
                  >
                    <NewsCard post={post} large={index === 0} />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-5" {...scrub(1)}>
            <div className="flex flex-col gap-2">
              {page.calendar.eyebrow ? <Eyebrow>{t(page.calendar.eyebrow)}</Eyebrow> : null}
              <h2 className="text-title text-fg font-extrabold">{t(page.calendar.title)}</h2>
              <p className="text-muted">{t(page.calendar.intro)}</p>
            </div>
            {events.length === 0 ? (
              <p className="text-muted">
                Next term&apos;s dates will be published before the holiday.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {events.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </ul>
            )}
            <IntentLink href="/events" className={buttonClasses('secondary', 'md', 'self-start')}>
              Full calendar
            </IntentLink>
          </div>
        </div>
      ),
    },
    {
      key: 'values',
      bg: '--color-canvas',
      labelledBy: 'values-heading',
      content: (
        <div className={cn(FRAME, 'py-24')}>
          {/* The bead lines up with the label inside the yellow block. */}
          <div className="relative [--marker-top:3rem]">
            <StoryMarker />
            <div className="scheme-sun bg-sun flex flex-col gap-10 rounded-2xl p-8 sm:p-12">
              <div className="flex max-w-3xl flex-col gap-3">
                <Eyebrow>{t(page.values.eyebrow ?? 'Our motto')}</Eyebrow>
                <h2
                  id="values-heading"
                  className="font-display text-fg text-[clamp(2.25rem,1.4rem+3.4vw,4.5rem)] leading-[1.02] font-extrabold tracking-[-0.035em]"
                >
                  {school.motto}
                </h2>
              </div>
              <ol className="grid gap-4 md:grid-cols-3">
                {about.values.items.map((value, index) => (
                  <li
                    key={`${index}-${value.title}`}
                    className="bg-surface flex flex-col gap-2 rounded-lg p-6"
                    {...scrub(index)}
                  >
                    <span
                      aria-hidden
                      className="bg-fg text-sun font-display grid size-10 place-items-center rounded-full font-extrabold"
                    >
                      {index + 1}
                    </span>
                    <h3 className="text-fg text-lg font-bold">{value.title}</h3>
                    <p className="text-muted text-[0.9375rem]">{value.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      ),
    },
    ...(testimonials.length > 0
      ? [
          {
            key: 'words',
            bg: '--color-canvas-raised',
            labelledBy: 'testimonials-heading',
            content: (
              <div className={cn(FRAME, 'py-24')}>
                <StoryHeading
                  id="testimonials-heading"
                  eyebrow="In their words"
                  title="What families say"
                />
                <ul className="grid gap-4 md:grid-cols-3">
                  {testimonials.map((row, index) => (
                    <li
                      key={row.id}
                      className="bg-surface shadow-depth flex flex-col gap-4 rounded-lg p-7"
                      {...scrub(index)}
                    >
                      <Quote
                        aria-hidden
                        size={24}
                        strokeWidth={1.75}
                        className="text-accent-text"
                      />
                      <figure className="flex flex-1 flex-col justify-between gap-4">
                        <blockquote className="text-fg text-lg leading-relaxed">
                          “{row.quote}”
                        </blockquote>
                        <figcaption className="text-sm">
                          <span className="text-fg block font-bold">{row.name}</span>
                          <span className="text-muted">{row.role}</span>
                        </figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              </div>
            ),
          } satisfies StorySectionDef,
        ]
      : []),
    {
      key: 'admissions',
      bg: '--color-forest',
      labelledBy: 'cta-heading',
      content: (
        <div
          className={cn(
            FRAME,
            'grid gap-12 pt-24 pb-28 scheme-dark lg:grid-cols-[1.3fr_1fr] lg:items-center',
          )}
        >
          <div className="relative flex flex-col gap-5" {...scrub(0)}>
            <StoryMarker />
            <Eyebrow>Admissions</Eyebrow>
            <h2 id="cta-heading" className="text-headline text-fg">
              {school.admissionsOpen ? t(page.cta.openTitle) : t(page.cta.closedTitle)}
            </h2>
            <p className="text-muted max-w-xl text-lg">{t(page.cta.body)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <IntentLink href="/admissions/apply" className={buttonClasses('gold', 'lg')}>
                {t(page.hero.primaryLabel)}
                <ArrowRight aria-hidden size={20} strokeWidth={2} />
              </IntentLink>
              <IntentLink href="/admissions" className={buttonClasses('secondary', 'lg')}>
                {t(page.cta.buttonLabel)}
              </IntentLink>
            </div>
          </div>
          {/* A plain form: it works before (and without) any JavaScript, and opens
              the status page with the reference filled in. */}
          <form
            action="/admissions/status"
            method="get"
            className="bg-surface border-line flex flex-col gap-4 rounded-xl border p-7 sm:p-8"
            {...scrub(1)}
          >
            <h3 className="text-title text-fg font-bold">Already applied?</h3>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="home-reference" className="text-fg text-sm font-medium">
                Application reference
              </label>
              <input
                id="home-reference"
                name="reference"
                required
                pattern="[Nn][Hh][Cc]-[0-9]{2}-[0-9]{5}"
                title="Like NHC-27-00123"
                placeholder="NHC-27-00123"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-describedby="home-reference-hint"
                className="border-line-strong bg-surface-strong text-fg placeholder:text-subtle focus-visible:border-accent focus-visible:ring-accent/40 min-h-12 w-full rounded-md border-2 px-4 py-2.5 text-[1rem] outline-none focus-visible:ring-2"
              />
              <p id="home-reference-hint" className="text-subtle text-sm">
                It is on the email we sent when you applied.
              </p>
            </div>
            <button type="submit" className={buttonClasses('paper', 'md')}>
              Check status
            </button>
          </form>
        </div>
      ),
    },
  ];

  // Which sections show, and in what order, is set under Website -> Content
  // settings. Backgrounds alternate so neighbours always differ, whatever the
  // order; the admissions band keeps its own colour.
  const shown = settings.homeSections
    .filter((item) => item.visible)
    .flatMap((item) => all.find((section) => section.key === item.key) ?? []);
  const sections = [
    ...all.filter((section) => section.key === 'hero'),
    ...shown.map((section, index): StorySectionDef =>
      section.bg === '--color-forest'
        ? section
        : { ...section, bg: index % 2 === 0 ? '--color-canvas' : '--color-canvas-raised' },
    ),
  ];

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
          logo: `${base}/app-icon/512`,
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
      {/* Full screen from the very top (behind the floating header) down to the
          footer, which follows straight on. */}
      <Story sections={sections} className="-mt-(--site-header-h) -mb-24" />
    </>
  );
}
