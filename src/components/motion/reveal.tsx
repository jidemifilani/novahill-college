'use client';

import * as m from 'motion/react-m';
import type { Variants } from 'motion/react';
import type { ReactNode } from 'react';

import { DURATION, EASE_OUT_EXPO } from '@/lib/motion';

/**
 * Scroll reveals: content below the fold rises 16 px into place the first
 * time it is seen, so the eye follows the page as it unfolds. Never used on
 * the first screen (it would delay the largest paint).
 *
 * Content is still readable when motion cannot run: globals.css shows every
 * [data-reveal] element in low-data mode, in print and without JavaScript.
 */

const item: Variants = {
  hidden: { opacity: 0, y: 16 },
  shown: { opacity: 1, y: 0, transition: { duration: DURATION.view, ease: EASE_OUT_EXPO } },
};

const group: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

// "some" + a bottom margin: starts when the top edge is a little way in,
// whatever the element's height.
const VIEWPORT = { once: true, amount: 'some', margin: '0px 0px -10% 0px' } as const;

type Tag = 'div' | 'ul' | 'ol' | 'section';

const tags = { div: m.div, ul: m.ul, ol: m.ol, section: m.section, li: m.li } as const;

/** One block that rises into view. */
export const Reveal = ({
  children,
  className,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: Tag;
}) => {
  const Component = tags[as];
  return (
    <Component
      data-reveal=""
      className={className}
      variants={item}
      initial="hidden"
      whileInView="shown"
      viewport={VIEWPORT}
    >
      {children}
    </Component>
  );
};

/** A list whose items arrive one after another (60 ms apart). */
export const RevealGroup = ({
  children,
  className,
  as = 'ul',
}: {
  children: ReactNode;
  className?: string;
  as?: Tag;
}) => {
  const Component = tags[as];
  return (
    <Component
      className={className}
      variants={group}
      initial="hidden"
      whileInView="shown"
      viewport={VIEWPORT}
    >
      {children}
    </Component>
  );
};

export const RevealItem = ({
  children,
  className,
  as = 'li',
}: {
  children: ReactNode;
  className?: string;
  as?: 'li' | 'div';
}) => {
  const Component = tags[as];
  return (
    <Component data-reveal="" className={className} variants={item}>
      {children}
    </Component>
  );
};
