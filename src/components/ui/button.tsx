import { Slot } from '@radix-ui/react-slot';
import { LoaderCircle } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

/**
 * Buttons. One primary per viewport (CLAUDE.md principle 01): `primary` has the
 * holographic edge and glow; everything else is quieter. Touch targets are at
 * least 44px tall. `loading` keeps the label in place (no layout shift),
 * disables the button and announces the busy state.
 */

const VARIANTS = {
  primary:
    'holo-edge bg-accent text-on-accent hover:bg-accent-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  secondary:
    'glass text-fg hover:bg-glass-strong hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  ghost:
    'text-fg hover:bg-glass-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  danger:
    'bg-danger-strong text-on-danger hover:brightness-110 focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  gold: 'bg-gold text-on-gold hover:brightness-105 focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
} as const;

const SIZES = {
  sm: 'min-h-11 px-3.5 text-sm gap-1.5',
  md: 'min-h-11 px-5 text-[0.9375rem] gap-2',
  lg: 'min-h-13 px-7 text-base gap-2.5',
  icon: 'size-11 justify-center',
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  loading?: boolean;
  asChild?: boolean;
};

export const buttonClasses = (
  variant: keyof typeof VARIANTS = 'primary',
  size: keyof typeof SIZES = 'md',
  /** Extra classes, merged so a conflicting utility (hidden, justify-between) wins. */
  extra?: string,
) =>
  cn(
    'press inline-flex cursor-pointer select-none items-center justify-center rounded-md font-semibold whitespace-nowrap outline-none',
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
    asChild = false,
    className,
    children,
    disabled,
    type,
    ...props
  },
  ref,
) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      ref={ref}
      className={cn(buttonClasses(variant, size), className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...(asChild ? {} : { type: type ?? 'button' })}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? (
            <LoaderCircle aria-hidden size={16} strokeWidth={1.75} className="animate-spin" />
          ) : null}
          {children}
        </>
      )}
    </Component>
  );
});
