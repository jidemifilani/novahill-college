'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Maximize2, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Button } from './button';
import { overlayClasses } from './overlay';

/**
 * A page opened as a pop-out panel over the page you came from (an
 * intercepted route). The URL is the real page's URL, so it can be shared,
 * bookmarked or reloaded (a reload shows the full page). Closing goes back,
 * so the browser's Back button closes it too.
 *
 * Radix supplies the focus trap, Escape to close and the dialog semantics.
 * The panel slides in from the right on wide screens and fills the screen
 * on phones (CLAUDE.md section 2.3: no hard cuts).
 */
export const RoutePanel = ({
  path,
  title,
  description,
  children,
  wide = false,
}: {
  /** The page's own URL; the panel hides itself anywhere else. */
  path: string;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);

  // A soft navigation elsewhere leaves this slot behind; never show it there.
  if (pathname !== path) return null;

  const close = (next: boolean) => {
    if (next) return;
    setOpen(false);
    router.back();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={close}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClasses} />
        <DialogPrimitive.Content
          className={cn(
            'glass-strong shadow-depth fixed inset-0 z-50 flex flex-col outline-none sm:inset-y-3 sm:right-3 sm:left-auto sm:rounded-xl',
            wide ? 'sm:w-[min(56rem,calc(100vw-1.5rem))]' : 'sm:w-[min(44rem,calc(100vw-1.5rem))]',
            'data-[state=open]:animate-[sheet-in_280ms_var(--ease-out-expo)]',
          )}
        >
          <div className="border-line flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogPrimitive.Title className="text-fg text-title font-semibold">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description
                className={description ? 'text-muted text-sm' : 'sr-only'}
              >
                {description ?? title}
              </DialogPrimitive.Description>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {/* A full page load, so the page opens on its own instead of in the panel again. */}
              <a
                href={path}
                className="text-muted hover:text-fg focus-visible:ring-accent inline-flex size-11 items-center justify-center rounded-md outline-none focus-visible:ring-2"
                aria-label="Open as a full page"
                title="Open as a full page"
              >
                <Maximize2 aria-hidden size={20} strokeWidth={1.75} />
              </a>
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close">
                  <X aria-hidden size={20} strokeWidth={1.75} />
                </Button>
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {children}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
