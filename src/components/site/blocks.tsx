import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { ViewTransition, type ReactNode } from 'react';

import { HoverSheen } from '@/components/motion/hover-sheen';
import { Badge, Card, Eyebrow, FRAME } from '@/components/ui/surface';
import { ServerImage } from '@/components/ui/server-image';
import { EVENT_CATEGORY_LABEL, NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { cn, dateChip, formatDate, formatTime } from '@/lib/utils';
import type { EventItem, NewsCard as NewsCardData } from '@/server/content-service';
import type { ResolvedImage } from '@/server/site-content';

import { IntentLink } from './intent-link';

/**
 * Building blocks shared by public pages. The visual hierarchy is always
 * badge -> heading -> body -> primary action -> secondary link (principle 03).
 */

export const PageHero = ({
  eyebrow,
  title,
  children,
  actions,
  aside,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
}) => (
  // A mint band that runs up behind the floating header, like the home page's photo.
  <div className="bg-canvas-raised -mt-(--site-header-h) pt-(--site-header-h)">
    <div
      className={cn(
        FRAME,
        'grid gap-10 pt-12 pb-14 sm:pt-16 sm:pb-20 lg:grid-cols-[1.15fr_1fr] lg:items-center',
      )}
    >
      <div className="rise-in flex flex-col gap-5">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="text-display text-fg font-extrabold">{title}</h1>
        {children ? (
          <div className="text-muted max-w-2xl text-lg leading-relaxed">{children}</div>
        ) : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
      {aside ? <div className="rise-move">{aside}</div> : null}
    </div>
  </div>
);

export const SectionHeading = ({
  id,
  eyebrow,
  title,
  children,
  action,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div className="flex max-w-2xl flex-col gap-3">
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h2 id={id} className="text-headline text-fg">
        {title}
      </h2>
      {children ? <p className="text-muted">{children}</p> : null}
    </div>
    {action}
  </div>
);

/**
 * A story's cover photo: the one chosen in the news editor, or a built-in photo
 * that matches the headline (lib/news-photo.ts). On a card it is decorative,
 * because the headline beside it says the same thing; on the story itself it
 * carries its description, and its credit goes in a caption.
 */
export const NewsCover = ({
  cover,
  sizes,
  decorative = false,
  eager = false,
  className,
}: {
  cover: ResolvedImage;
  sizes: string;
  decorative?: boolean;
  eager?: boolean;
  className?: string;
}) => (
  <ServerImage
    src={cover.src}
    alt={decorative ? '' : cover.alt}
    fill
    sizes={sizes}
    eager={eager}
    className={cn('object-cover', className)}
    style={{ objectPosition: cover.focus }}
  />
);

export const NewsCard = ({ post, large = false }: { post: NewsCardData; large?: boolean }) => (
  <Card
    as="article"
    padded={false}
    className={cn('group relative isolate flex flex-col overflow-hidden', large && 'md:col-span-2')}
  >
    <HoverSheen />
    <ViewTransition name={`news-cover-${post.slug}`} share="morph" default="none">
      <div
        className={cn(
          'bg-surface-strong relative overflow-hidden',
          large ? 'aspect-[16/8]' : 'aspect-[16/9]',
        )}
      >
        <NewsCover
          cover={post.cover}
          decorative
          sizes={large ? '(min-width: 768px) 66vw, 100vw' : '(min-width: 768px) 33vw, 100vw'}
          className="ease-out-expo transition-transform duration-500 group-hover:scale-[1.04]"
        />
      </div>
    </ViewTransition>
    <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={post.category === 'ANNOUNCEMENT' ? 'gold' : 'accent'}>
          {NEWS_CATEGORY_LABEL[post.category]}
        </Badge>
        <span className="text-subtle text-sm">{formatDate(post.publishedAt)}</span>
      </div>
      <h3 className={cn('text-fg font-semibold', large ? 'text-title' : 'text-lg leading-snug')}>
        <IntentLink
          href={`/news/${post.slug}`}
          className="after:absolute after:inset-0 focus-visible:outline-none"
        >
          {post.title}
        </IntentLink>
      </h3>
      <p className="text-muted line-clamp-3 text-[0.9375rem]">{post.excerpt}</p>
    </div>
  </Card>
);

export const EventRow = ({ event }: { event: EventItem }) => {
  const chip = dateChip(event.startsAt);
  return (
    <li className="glass flex gap-4 rounded-lg p-4">
      <div className="bg-accent-soft text-accent-text flex w-16 shrink-0 flex-col items-center justify-center rounded-md py-2">
        <span className="text-2xl leading-none font-bold tabular-nums">{chip.day}</span>
        <span className="text-xs font-semibold tracking-wide uppercase">{chip.month}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-fg font-semibold">{event.title}</h3>
          <Badge
            tone={
              event.category === 'ADMISSIONS'
                ? 'gold'
                : event.category === 'HOLIDAY'
                  ? 'neutral'
                  : 'accent'
            }
          >
            {EVENT_CATEGORY_LABEL[event.category]}
          </Badge>
        </div>
        <p className="text-muted text-sm">{event.summary}</p>
        <p className="text-subtle flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays aria-hidden size={16} strokeWidth={1.75} />
            {formatDate(event.startsAt)}
            {event.endsAt && formatDate(event.endsAt) !== formatDate(event.startsAt)
              ? ` to ${formatDate(event.endsAt)}`
              : ''}
          </span>
          {!event.allDay ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock aria-hidden size={16} strokeWidth={1.75} />
              {formatTime(event.startsAt)}
              {event.endsAt ? ` to ${formatTime(event.endsAt)}` : ''}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden size={16} strokeWidth={1.75} />
            {event.location}
          </span>
        </p>
      </div>
    </li>
  );
};
