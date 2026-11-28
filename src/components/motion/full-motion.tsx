'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

import { DURATION, EASE_OUT_EXPO } from '@/lib/motion';

const loadMax = () => import('./features-max').then((module) => module.default);

/**
 * Motion (motion.dev) for the components that need physics: the photo
 * lightbox, the menu sheet and the staff photo grid. Each of those loads only
 * when used, so no ordinary page downloads Motion's React runtime.
 *
 *  - LazyMotion loads drag and layout features on demand; `strict` stops
 *    anyone importing the full `motion` component (use `m` from motion/react-m).
 *  - reducedMotion="user" drops movement for people who ask their device for
 *    less motion, keeping only opacity fades (CLAUDE.md section 2.5).
 */
export const FullMotion = ({ children }: { children: ReactNode }) => (
  <MotionConfig reducedMotion="user" transition={{ duration: DURATION.state, ease: EASE_OUT_EXPO }}>
    <LazyMotion features={loadMax} strict>
      {children}
    </LazyMotion>
  </MotionConfig>
);
