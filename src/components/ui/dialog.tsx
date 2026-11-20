'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';

import { wireTrigger } from './lazy-trigger';

/**
 * Dialog with a lazily loaded body. Only the trigger renders up front; the
 * Radix Dialog (./dialog-impl) loads on first open and is pre-warmed on hover
 * or focus. Works controlled (open + onOpenChange) or uncontrolled.
 */

const load = () => import('./dialog-impl');
const DialogImpl = dynamic(() => load().then((module) => module.Dialog), { ssr: false });

export const Dialog = ({
  open,
  onOpenChange,
  trigger,
  ...rest
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  const controlled = open !== undefined;
  const [innerOpen, setInnerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const isOpen = controlled ? Boolean(open) : innerOpen;

  const setOpen = (next: boolean) => {
    if (next) setMounted(true);
    if (!controlled) setInnerOpen(next);
    onOpenChange?.(next);
  };

  return (
    <>
      {trigger
        ? wireTrigger(trigger, {
            open: isOpen,
            onOpen: () => setOpen(true),
            warm: () => void load(),
          })
        : null}
      {mounted || isOpen ? <DialogImpl open={isOpen} onOpenChange={setOpen} {...rest} /> : null}
    </>
  );
};
