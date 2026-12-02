'use client';

import { useEffect } from 'react';
import { Toaster as SonnerToaster } from 'sonner';

/**
 * Sonner, themed through the design tokens. Loaded lazily by ./toast.
 * `onReady` fires after Sonner has subscribed (child effects run first), so a
 * toast raised at that point is never dropped.
 */
export const Toaster = ({ onReady }: { onReady: () => void }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: '!bg-glass-strong !rounded-lg !border-line !text-fg !shadow-depth',
          description: '!text-muted',
          success: '[&_[data-icon]]:!text-success',
          error: '[&_[data-icon]]:!text-danger',
          closeButton: '!bg-surface !border-line !text-fg',
          actionButton:
            '!bg-accent !text-on-accent !min-h-11 !shrink-0 !rounded-(--radius-control) !px-4 !text-sm !font-bold',
        },
      }}
    />
  );
};
