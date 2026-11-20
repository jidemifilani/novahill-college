'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';

import { wireTrigger } from './lazy-trigger';

/**
 * Confirmation for destructive or irreversible actions. Only the trigger
 * renders up front; the Radix AlertDialog loads on first open (pre-warmed on
 * hover or focus), keeping it out of every staff page's first download.
 */

const load = () => import('./confirm-dialog-impl');
const ConfirmDialogImpl = dynamic(load, { ssr: false });

export const ConfirmDialog = ({
  trigger,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<boolean>;
}) => {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  return (
    <>
      {wireTrigger(trigger, {
        open,
        onOpen: () => {
          setMounted(true);
          setOpen(true);
        },
        warm: () => void load(),
      })}
      {mounted ? (
        <ConfirmDialogImpl
          open={open}
          onOpenChange={setOpen}
          title={title}
          description={description}
          confirmLabel={confirmLabel}
          tone={tone}
          onConfirm={onConfirm}
        />
      ) : null}
    </>
  );
};
