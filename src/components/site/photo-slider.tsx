'use client';

import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type Slide = {
  id: string;
  /** A short line shown with the slide, e.g. "Inter-house sports day". */
  caption: string;
  /** "Photo: Name, CC BY-SA 4.0"; the licences require it. */
  credit: string;
  /** The picture, rendered on the server (see photo-slides.tsx). */
  media: ReactNode;
};

const INTERVAL_MS = 6500;
const SWIPE_PX = 48;

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

type View = { index: number; mounted: number[] };

/** Moves to a slide and keeps it (and, unless saving data, the next one) in the page. */
const moveTo = (view: View, target: number, count: number, lite: boolean): View => {
  const index = (target + count) % count;
  const wanted = lite ? [index] : [index, (index + 1) % count];
  return { index, mounted: [...new Set([...view.mounted, ...wanted])] };
};

const controlClasses =
  'bg-paper/90 text-ink hover:bg-paper focus-visible:ring-sun inline-flex size-11 shrink-0 items-center justify-center rounded-full shadow-md outline-none focus-visible:ring-2';

/**
 * Photo slideshow (WAI-ARIA carousel pattern). Slides advance every 6.5 s
 * with a crossfade and a slow zoom. It does not advance:
 *  - while the pointer is over it or anything inside has keyboard focus,
 *  - while the tab is hidden,
 *  - when the device asks for reduced motion, or in low-data mode, unless
 *    the visitor presses play,
 *  - once the visitor pauses or picks a slide (UI/UX Pro Max: auto-rotating
 *    content needs user control).
 *
 * Only the current and next slide are in the page, so later photos download
 * just before they show; in low-data mode only the current one is. Previous
 * and next buttons, dots, swipe and the arrow keys all work.
 */
export const PhotoSlider = ({
  label,
  slides,
  variant = 'frame',
  lite = false,
  children,
}: {
  label: string;
  slides: Slide[];
  variant?: 'hero' | 'frame';
  lite?: boolean;
  /** Content laid over the photos (the home page headline). */
  children?: ReactNode;
}) => {
  const count = slides.length;
  const [view, setView] = useState<View>(() => ({
    index: 0,
    mounted: lite || count < 2 ? [0] : [0, 1],
  }));
  const [choice, setChoice] = useState<'auto' | 'playing' | 'paused'>('auto');
  const [held, setHeld] = useState(false);
  const pointerStart = useRef<number | null>(null);
  const root = useRef<HTMLElement>(null);
  // The server renders the paused state; the real preference applies on hydration.
  const reduceMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
  const playing =
    count > 1 && (choice === 'playing' || (choice === 'auto' && !reduceMotion && !lite));

  useEffect(() => {
    if (!playing || held) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) setView((current) => moveTo(current, current.index + 1, count, lite));
    }, INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [playing, held, view.index, count, lite]);

  const choose = (target: number) => {
    setChoice('paused');
    setView((current) => moveTo(current, target, count, lite));
  };

  const { index, mounted } = view;
  const current = slides[index];
  if (!current) return null;
  const hero = variant === 'hero';

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHeld(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setHeld(false);
      }}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
      onPointerDown={(event) => {
        pointerStart.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (pointerStart.current === null) return;
        const moved = event.clientX - pointerStart.current;
        pointerStart.current = null;
        if (Math.abs(moved) >= SWIPE_PX) choose(index + (moved < 0 ? 1 : -1));
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') choose(index + 1);
        if (event.key === 'ArrowLeft') choose(index - 1);
      }}
      className={cn(
        'bg-surface relative isolate touch-pan-y overflow-hidden',
        // The hero fills the whole first screen (and grows if its text needs more room).
        hero ? 'min-h-[max(38rem,100svh)]' : 'aspect-[4/3] rounded-xl',
      )}
    >
      {slides.map((slide, position) =>
        mounted.includes(position) ? (
          <div
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} of ${count}: ${slide.caption}`}
            aria-hidden={position !== index}
            className={cn(
              'ease-out-expo absolute inset-0 -z-20 transition-opacity duration-700',
              position === index ? 'opacity-100' : 'opacity-0',
            )}
          >
            <div className={cn('absolute inset-0', position === index && !lite && 'slide-zoom')}>
              {slide.media}
            </div>
          </div>
        ) : null,
      )}

      {hero ? (
        // Keeps the headline area readable over any photo.
        <div
          aria-hidden
          className="from-ink/95 via-ink/75 to-ink/35 lg:via-ink/80 lg:to-ink/10 absolute inset-0 -z-10 bg-gradient-to-t lg:bg-gradient-to-r"
        />
      ) : null}

      {children}

      <div
        className={cn(
          'absolute z-20 flex flex-wrap items-end justify-between gap-2 sm:left-auto sm:justify-end',
          hero
            ? // Clear of the figures that rise over the bottom of the home photo.
              'right-(--frame-gutter) bottom-20 left-(--frame-gutter) sm:bottom-24'
            : 'right-3 bottom-3 left-3 sm:right-4 sm:bottom-4',
        )}
      >
        <p
          aria-live={playing ? 'off' : 'polite'}
          className={cn(
            'bg-paper/90 text-ink max-w-[min(100%,22rem)] rounded-2xl px-3.5 py-2 text-xs leading-snug shadow-md',
            hero && 'hidden sm:block',
          )}
        >
          <span className="block font-semibold">{current.caption}</span>
          {current.credit ? <span className="text-ink/75">{current.credit}</span> : null}
        </p>
        {count > 1 ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => choose(index - 1)}
              className={controlClasses}
              aria-label="Previous photo"
            >
              <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => setChoice(playing ? 'paused' : 'playing')}
              className={controlClasses}
              aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
            >
              {playing ? (
                <Pause aria-hidden size={20} strokeWidth={1.75} />
              ) : (
                <Play aria-hidden size={20} strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => choose(index + 1)}
              className={controlClasses}
              aria-label="Next photo"
            >
              <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
            </button>
          </div>
        ) : null}
      </div>

      {count > 1 ? (
        <div
          className={cn(
            'absolute z-20 hidden sm:flex',
            // Below the floating header, in line with the page frame.
            hero
              ? 'top-[calc(var(--site-header-h)+0.5rem)] right-(--frame-gutter)'
              : 'top-2 right-2',
          )}
          role="group"
          aria-label="Choose a photo"
        >
          {slides.map((slide, position) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => choose(position)}
              aria-label={`Photo ${position + 1}: ${slide.caption}`}
              aria-current={position === index ? 'true' : undefined}
              className="group focus-visible:ring-accent inline-flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2"
            >
              <span
                className={cn(
                  'block size-2.5 rounded-full shadow ring-1 ring-black/20 transition-colors duration-200',
                  position === index ? 'bg-sun' : 'bg-paper/80 group-hover:bg-paper',
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
};
