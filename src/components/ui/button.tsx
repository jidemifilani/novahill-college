import { LoaderCircle } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

/**
 * Buttons: pills (Campus Bright). One primary per viewport (CLAUDE.md
 * principle 01): `primary` is the solid school green with a soft lift;
 * `gold` is the sun-yellow fill for the one big call to action on a photo or a
 * green band; `paper` is the white pill beside it; everything else is quieter. Touch targets are at
 * least 44px tall. `loading` keeps the label in place (no layout shift),
 * disables the button and announces the busy state.
 */

const VARIANTS = {
  primary:
    'holo-edge bg-accent text-on-accent hover:bg-accent-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  secondary:
    'bg-surface border border-line-strong text-fg hover:bg-surface-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  ghost:
    'text-fg hover:bg-surface-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  danger:
    'bg-danger-strong text-on-danger hover:brightness-110 focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  gold: 'bg-sun text-on-sun hover:brightness-95 focus-visible:ring-2 focus-visible:ring-sun focus-visible:ring-offset-2 focus-visible:ring-offset-ink',
  paper:
    'bg-paper text-ink hover:bg-paper/90 focus-visible:ring-2 focus-visible:ring-sun focus-visible:ring-offset-2 focus-visible:ring-offset-ink',
} as const;

const SIZES = {
  sm: 'min-h-11 px-4 text-sm gap-1.5',
  md: 'min-h-12 px-6 text-[0.9375rem] gap-2',
  lg: 'min-h-14 px-8 text-[1.0625rem] gap-2.5',
  icon: 'size-11 justify-center',
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  loading?: boolean;
};

export const buttonClasses = (
  variant: keyof typeof VARIANTS = 'primary',
  size: keyof typeof SIZES = 'md',
  /** Extra classes, merged so a conflicting utility (hidden, justify-between) wins. */
  extra?: string,
) =>
  cn(
    'press inline-flex cursor-pointer select-none items-center justify-center rounded-(--radius-control) font-bold whitespace-nowrap outline-none',
    'disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    extra,
  );

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    className,
    children,
    disabled,
    type,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(buttonClasses(variant, size), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      type={type ?? 'button'}
      {...props}
    >
      {loading ? (
        <LoaderCircle aria-hidden size={16} strokeWidth={1.75} className="animate-spin" />
      ) : null}
      {children}
    </button>
  );
});
