'use client';

import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { useState, type ReactNode } from 'react';

import { Button } from './button';
import { overlayClasses, useFocusReturn } from './dialog-impl';

/**
 * The Radix AlertDialog behind ConfirmDialog (./confirm-dialog), loaded on
 * first open. Controlled by the wrapper. The confirm button shows its own
 * loading state, and the dialog only closes once the action has finished, so a
 * slow request can't be dismissed half-way.
 */
export default function ConfirmDialogImpl({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  onConfirm: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const focusReturn = useFocusReturn();

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlayClasses} />
        <AlertDialogPrimitive.Content
          {...focusReturn}
          className="glass-strong shadow-depth fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 outline-none data-[state=open]:animate-[rise-in_220ms_var(--ease-out-expo)]"
        >
          <AlertDialogPrimitive.Title className="text-fg text-lg font-semibold">
            {title}
          </AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="text-muted mt-2 text-sm">
            {description}
          </AlertDialogPrimitive.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                Cancel
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              variant={tone}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                const done = await onConfirm();
                setBusy(false);
                if (done) onOpenChange(false);
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
