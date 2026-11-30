'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { DURATION, EASE_OUT_EXPO } from '@/lib/motion';

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

type Unit = { trigger: HTMLElement; items: HTMLElement[] };

/**
 * Elements marked [data-scrub] (the home page's scroll story) are animated by
 * CSS scroll timelines where the browser has them; this controller only
 * reveals them where it does not, or under reduced motion (opacity only).
 */
const cssScrubs = () =>
  typeof CSS !== 'undefined' &&
  CSS.supports('animation-timeline: view()') &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Groups animate their [data-reveal] children in turn; lone [data-reveal] blocks animate alone. */
const collect = (): Unit[] => {
  const skipScrub = cssScrubs();
  const units: Unit[] = [];
  for (const group of document.querySelectorAll<HTMLElement>(
    '[data-reveal-group]:not([data-reveal-ready])',
  )) {
    group.dataset.revealReady = '';
    const items = [...group.querySelectorAll<HTMLElement>(':scope > [data-reveal]')].filter(
      (item) => !(skipScrub && item.hasAttribute('data-scrub')),
    );
    if (items.length > 0) units.push({ trigger: group, items });
  }
  for (const block of document.querySelectorAll<HTMLElement>(
    '[data-reveal]:not([data-reveal-ready])',
  )) {
    block.dataset.revealReady = '';
    if (skipScrub && block.hasAttribute('data-scrub')) continue;
    if (!block.parentElement?.closest('[data-reveal-group]'))
      units.push({ trigger: block, items: [block] });
  }
  return units;
};

/**
 * Scroll reveals with Motion's vanilla API (motion.dev): content below the
 * fold rises 16 px into place the first time it is seen, 60 ms apart within a
 * group. Motion is imported only once the browser is idle, so it costs the
 * first download nothing. Content already on screen, or scrolled past, is left
 * alone. Low-data mode skips it; reduced motion keeps only the fade.
 */
export const RevealController = () => {
  const pathname = usePathname();

  useEffect(() => {
    if (document.documentElement.hasAttribute('data-lite')) return;
    let cancelled = false;
    const stops: (() => void)[] = [];
    // Hidden but not yet revealed. If this effect is torn down (navigation),
    // they are put back as they were, so nothing can be left invisible.
    const pending = new Set<Unit>();

    const start = async () => {
      // motion/mini: Motion's 2.5 KB WAAPI animate. Visibility uses a plain
      // IntersectionObserver (what Motion's own inView wraps), so the full
      // vanilla engine never downloads.
      const { animate } = await import('motion/mini');
      const inView = (target: Element, onEnter: () => void, options: { margin: string }) => {
        const observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) onEnter();
          },
          { rootMargin: options.margin },
        );
        observer.observe(target);
        return () => observer.disconnect();
      };
      if (cancelled) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const fold = window.innerHeight * 0.9;

      for (const unit of collect()) {
        const { trigger, items } = unit;
        // Already seen (on screen or above it): never hide what someone may be reading.
        if (trigger.getBoundingClientRect().top < fold) continue;
        for (const item of items) {
          item.style.opacity = '0';
          if (!reduce) item.style.transform = 'translateY(16px)';
        }
        pending.add(unit);
        const stop = inView(
          trigger,
          () => {
            pending.delete(unit);
            items.forEach((item, index) => {
              const keyframes = reduce
                ? { opacity: [0, 1] }
                : { opacity: [0, 1], transform: ['translateY(16px)', 'none'] };
              void Promise.resolve(
                animate(item, keyframes, {
                  duration: DURATION.view,
                  delay: index * 0.06,
                  ease: EASE_OUT_EXPO as unknown as [number, number, number, number],
                }),
              ).then(() => {
                item.style.opacity = '';
                item.style.transform = '';
              });
            });
            stop();
          },
          { margin: '0px 0px -10% 0px' },
        );
        stops.push(stop);
      }
    };

    const idle = window as IdleWindow;
    let handle: number | undefined;
    let timer: number | undefined;
    if (idle.requestIdleCallback)
      handle = idle.requestIdleCallback(() => void start(), { timeout: 1200 });
    else timer = window.setTimeout(() => void start(), 300);

    return () => {
      cancelled = true;
      if (handle !== undefined) idle.cancelIdleCallback?.(handle);
      if (timer !== undefined) window.clearTimeout(timer);
      for (const stop of stops) stop();
      for (const { trigger, items } of pending) {
        delete trigger.dataset.revealReady;
        for (const item of items) {
          delete item.dataset.revealReady;
          item.style.opacity = '';
          item.style.transform = '';
        }
      }
    };
  }, [pathname]);

  return null;
};
