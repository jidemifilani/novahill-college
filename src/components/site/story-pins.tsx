'use client';

import { useEffect } from 'react';

const PINNING = '(min-width: 768px) and (prefers-reduced-motion: no-preference)';

/**
 * Turns on the home page's pinned sections (globals.css, "Home: one scroll
 * story"). Each section sticks once its bottom reaches the bottom of the
 * screen, so a section taller than the screen is read in full before the next
 * one slides over it: --stick-top is the screen height minus the section's
 * height (never above 0). Without JavaScript, on phones and under reduced
 * motion, nothing pins and the page simply scrolls.
 */
export const StoryPins = () => {
  useEffect(() => {
    const story = document.querySelector<HTMLElement>('[data-story]');
    if (!story) return;
    const sections = [...story.querySelectorAll<HTMLElement>(':scope > [data-story-section]')];
    const media = window.matchMedia(PINNING);

    const measure = () => {
      if (!media.matches) return;
      const screen = window.innerHeight;
      for (const section of sections) {
        section.style.setProperty('--stick-top', `${Math.min(0, screen - section.offsetHeight)}px`);
      }
    };
    const apply = () => {
      if (media.matches) {
        measure();
        story.dataset.pins = 'on';
      } else {
        delete story.dataset.pins;
      }
    };

    const resize = new ResizeObserver(measure);
    sections.forEach((section) => resize.observe(section));
    window.addEventListener('resize', measure, { passive: true });
    media.addEventListener('change', apply);
    apply();
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', measure);
      media.removeEventListener('change', apply);
      delete story.dataset.pins;
    };
  }, []);

  return null;
};
