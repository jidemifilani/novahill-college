'use client';

import { LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';

const loadMax = () => import('./features-max').then((module) => module.default);

/**
 * Adds drag and layout animation to its children. Kept out of the site-wide
 * provider so ordinary pages never download it (CLAUDE.md section 8).
 */
export const FullMotion = ({ children }: { children: ReactNode }) => (
  <LazyMotion features={loadMax}>{children}</LazyMotion>
);
