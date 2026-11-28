'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

import { DURATION, EASE_OUT_EXPO } from '@/lib/motion';

const loadFeatures = () => import('./features').then((module) => module.default);

/**
 * One Motion setup for the whole app:
 *  - features load lazily, and `strict` stops anyone importing the full
 *    `motion` component by mistake (use `m` from motion/react-m);
 *  - reducedMotion="user" drops movement for people who ask their device for
 *    less motion, keeping only opacity fades (CLAUDE.md section 2.5);
 *  - the CSP nonce covers the few style tags Motion writes.
 */
export const MotionProvider = ({
  nonce,
  children,
}: {
  nonce?: string | undefined;
  children: ReactNode;
}) => (
  <MotionConfig
    reducedMotion="user"
    nonce={nonce}
    transition={{ duration: DURATION.state, ease: EASE_OUT_EXPO }}
  >
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  </MotionConfig>
);
