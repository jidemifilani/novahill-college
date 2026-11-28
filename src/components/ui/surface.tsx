import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Glass surfaces (layer 2) with an optional holographic sheen (layer 3). A
 * card never nests another glass card, which keeps every region at three
 * translucent layers or fewer.
 */

type CardProps = HTMLAttributes<HTMLDivElement> & {
  holo?: boolean;
  padded?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
};

export const Card = ({
  holo = false,
  padded = true,
  as: Tag = 'div',
  className,
  ...props
}: CardProps) => (
  <Tag
    className={cn(
      'glass shadow-depth rounded-lg',
      holo && 'holo',
      padded && 'p-5 sm:p-6',
      className,
    )}
    {...props}
  />
);

const BADGE_TONES = {
  accent: 'bg-accent-soft text-accent-text',
  gold: 'bg-gold-soft text-gold',
  success: 'bg-success-soft text-success',
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-glass-strong text-muted',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export const Badge = ({
  tone = 'accent',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tracking-wide whitespace-nowrap',
      BADGE_TONES[tone],
      className,
    )}
  >
    {children}
  </span>
);

/** Small uppercase label above a heading: Badge -> Heading -> Body -> CTA. */
export const Eyebrow = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p
    className={cn('text-accent-text text-xs font-semibold tracking-[0.18em] uppercase', className)}
  >
    {children}
  </p>
);

export const Stat = ({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) => (
  <div className={cn('flex flex-col gap-1', className)}>
    <span className="text-muted text-sm font-medium">{label}</span>
    <span className="text-fg text-3xl font-bold tracking-tight tabular-nums">{value}</span>
    {hint ? <span className="text-subtle text-sm">{hint}</span> : null}
  </div>
);

/**
 * The page frame: full width with a fluid gutter, capped at 1920px (tokens in
 * globals.css). Every page container uses it so pages fill the screen the
 * same way. A narrower `max-w-*` passed after it (forms, articles) wins.
 */
export const FRAME = 'mx-auto w-full max-w-(--frame-max) px-(--frame-gutter)';

export const Section = ({
  children,
  className,
  id,
  labelledBy,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  labelledBy?: string;
}) => (
  <section id={id} aria-labelledby={labelledBy} className={cn(FRAME, className)}>
    {children}
  </section>
);
