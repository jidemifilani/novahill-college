'use client';

import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

import { DURATION, EASE_OUT_EXPO, SPRING_MORPH } from '@/lib/motion';

import { FullMotion } from './full-motion';

/**
 * A grid or list whose items reflow smoothly (FLIP, transforms only) when one
 * is added or removed, so staff see where things went instead of a jump.
 * Items must have stable keys.
 */
export const AnimatedList = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <FullMotion>
    <ul className={className}>
      <AnimatePresence initial={false} mode="popLayout">
        {children}
      </AnimatePresence>
    </ul>
  </FullMotion>
);

export const AnimatedItem = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <m.li
    layout
    className={className}
    initial={{ opacity: 0, scale: 0.96 }}
    animate={{ opacity: 1, scale: 1 }}
    exit={{
      opacity: 0,
      scale: 0.96,
      transition: { duration: DURATION.press, ease: EASE_OUT_EXPO },
    }}
    transition={{ layout: SPRING_MORPH, duration: DURATION.state, ease: EASE_OUT_EXPO }}
  >
    {children}
  </m.li>
);
