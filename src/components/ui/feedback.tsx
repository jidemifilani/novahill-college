import { AlertTriangle, CheckCircle2, Info, LoaderCircle, type LucideIcon } from 'lucide-react';
import { forwardRef, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * The four feedback states (CLAUDE.md principle 04 and section 9): loading,
 * empty, error and success. Errors say what happened and how to fix it.
 */

export const Spinner = ({
  label = 'Loading',
  size = 20,
}: {
  label?: string;
  size?: 16 | 20 | 24;
}) => (
  <span role="status" className="text-muted inline-flex items-center gap-2">
    <LoaderCircle aria-hidden size={size} strokeWidth={1.75} className="animate-spin" />
    <span className="sr-only">{label}</span>
  </span>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div
    aria-hidden
    className={cn('bg-glass-strong animate-pulse rounded-md motion-reduce:animate-none', className)}
  />
);

const ALERT_TONES = {
  info: {
    icon: Info,
    classes: 'border-accent/40 bg-accent-soft text-fg',
    iconClass: 'text-accent-text',
  },
  success: {
    icon: CheckCircle2,
    classes: 'border-success/40 bg-success-soft text-fg',
    iconClass: 'text-success',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-warning/40 bg-warning-soft text-fg',
    iconClass: 'text-warning',
  },
  danger: {
    icon: AlertTriangle,
    classes: 'border-danger/45 bg-danger-soft text-fg',
    iconClass: 'text-danger',
  },
} as const;

export const InlineAlert = forwardRef<
  HTMLDivElement,
  {
    tone?: keyof typeof ALERT_TONES;
    title?: string;
    children?: ReactNode;
    className?: string;
    live?: boolean;
  }
>(function InlineAlert({ tone = 'info', title, children, className, live = true }, ref) {
  const { icon: Icon, classes, iconClass } = ALERT_TONES[tone];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={live ? (tone === 'danger' ? 'alert' : 'status') : undefined}
      className={cn(
        'flex gap-3 rounded-md border px-4 py-3 text-sm outline-none',
        classes,
        className,
      )}
    >
      <Icon aria-hidden size={20} strokeWidth={1.75} className={cn('mt-0.5 shrink-0', iconClass)} />
      <div className="flex flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-muted">{children}</div> : null}
      </div>
    </div>
  );
});

export const EmptyState = ({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) => (
  <div className={cn('flex flex-col items-center gap-3 px-6 py-12 text-center', className)}>
    <span className="bg-accent-soft text-accent-text grid size-12 place-items-center rounded-full">
      <Icon aria-hidden size={24} strokeWidth={1.75} />
    </span>
    <h3 className="text-fg text-lg font-semibold">{title}</h3>
    {children ? <div className="text-muted max-w-md text-sm">{children}</div> : null}
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);

/** Success morph: a drawn checkmark, shown briefly before the page moves on. */
export const SuccessMark = ({ className }: { className?: string }) => (
  <span
    className={cn(
      'bg-success-soft text-success grid size-14 place-items-center rounded-full',
      className,
    )}
  >
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={28}
      height={28}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path className="check-draw" d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);
