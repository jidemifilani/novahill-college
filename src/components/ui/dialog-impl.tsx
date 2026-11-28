'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useRef, type ReactNode } from 'react';

import { FullMotion } from '@/components/motion/full-motion';
import { SWIPE } from '@/lib/motion';
import { cn } from '@/lib/utils';

import { Button } from './button';

/**
 * Radix Dialog wrappers. Radix supplies focus trapping, focus return,
 * Escape-to-close and the ARIA wiring; these add the glass look and the
 * 200-280ms state-change motion (CLAUDE.md section 2.1).
 *
 * Each overlay lives in its own module so a page only downloads the
 * primitives it actually uses (CLAUDE.md section 8: under 170 KB per route).
 */

/**
 * Returns focus to whatever opened the overlay. These dialogs are opened by
 * lazily mounted wrappers rather than a Radix Trigger, and without a Trigger
 * Radix has nowhere to send focus on close. Radix calls onOpenAutoFocus just
 * before it moves focus in, while the opener still has it.
 */
export const useFocusReturn = () => {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event: Event) => {
      const element = opener.current;
      if (element && element.isConnected && element !== document.body) {
        event.preventDefault();
        element.focus();
      }
    },
  };
};

export const overlayClasses =
  'fixed inset-0 z-50 bg-canvas/70 backdrop-blur-sm data-[state=open]:animate-[rise-in_200ms_var(--ease-out-expo)]';

export const Dialog = ({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  className,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  const focusReturn = useFocusReturn();
  return (
    <DialogPrimitive.Root
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClasses} />
        <DialogPrimitive.Content
          {...focusReturn}
          className={cn(
            'glass-strong shadow-depth fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl p-6 outline-none',
            'data-[state=open]:animate-[rise-in_240ms_var(--ease-out-expo)]',
            className,
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <DialogPrimitive.Title className="text-fg text-title font-semibold">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-muted text-sm">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  {title}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close dialog">
                <X aria-hidden size={20} strokeWidth={1.75} />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

/** Slide-in sheet, used for the mobile navigation. */
export const Sheet = ({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) => {
  const focusReturn = useFocusReturn();
  // Drag to dismiss (CLAUDE.md section 2.4): the sheet follows the finger,
  // then a flick or a drag past 80 px slides it away at the finger's speed;
  // anything less springs it back. The close button and Escape still work.
  const x = useMotionValue(0);
  const reduceMotion = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) x.set(0);
  }, [open, x]);

  const settle = (dismiss: boolean, velocity: number) => {
    if (!dismiss) {
      void animate(x, 0, { type: 'spring', stiffness: 420, damping: 38, velocity });
      return;
    }
    if (reduceMotion) {
      onOpenChange(false);
      return;
    }
    const width = panel.current?.offsetWidth ?? 352;
    void animate(x, width, { type: 'spring', bounce: 0, duration: 0.3, velocity }).then(() =>
      onOpenChange(false),
    );
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClasses} />
        <FullMotion>
          <DialogPrimitive.Content {...focusReturn} asChild>
            <m.div
              ref={panel}
              drag="x"
              dragDirectionLock
              dragConstraints={{ left: 0 }}
              dragElastic={{ left: 0, right: 1 }}
              dragMomentum={false}
              onDragEnd={(_, info) =>
                settle(
                  info.offset.x >= SWIPE.distance || info.velocity.x >= SWIPE.velocity,
                  info.velocity.x,
                )
              }
              style={{ x }}
              className="glass-strong fixed inset-y-0 right-0 z-50 flex w-[min(22rem,100vw)] flex-col gap-4 overflow-y-auto p-5 outline-none data-[state=open]:animate-[sheet-in_280ms_var(--ease-out-expo)]"
            >
              <div className="flex items-center justify-between">
                <DialogPrimitive.Title className="text-fg text-lg font-semibold">
                  {title}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">
                  Navigation
                </DialogPrimitive.Description>
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" aria-label="Close menu">
                    <X aria-hidden size={20} strokeWidth={1.75} />
                  </Button>
                </DialogPrimitive.Close>
              </div>
              {children}
            </m.div>
          </DialogPrimitive.Content>
        </FullMotion>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
