'use client';

import { Search } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

/**
 * Search trigger and Ctrl/Cmd+K shortcut. The dialog itself (Radix Dialog,
 * focus trapping, voice search) is loaded on demand, so it is not part of
 * every page's first download (CLAUDE.md section 8). Hovering or focusing the
 * button pre-warms it, so it is usually ready before the click lands.
 */

const loadDialog = () => import('./command-palette-dialog');
const PaletteDialog = dynamic(loadDialog, { ssr: false });

export const CommandPalette = () => {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const show = (next: boolean) => {
    if (next) setMounted(true);
    setOpen(next);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMounted(true);
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => show(true)}
        onPointerEnter={() => void loadDialog()}
        onFocus={() => void loadDialog()}
        aria-keyshortcuts="Control+K Meta+K"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="text-muted gap-2"
      >
        <Search aria-hidden size={20} strokeWidth={1.75} />
        {/* The name comes from the text (WCAG 2.5.3, label in name): "Search the website". */}
        <span className="sr-only xl:not-sr-only">Search</span>
        <span className="sr-only"> the website</span>
        <kbd
          aria-hidden
          className="border-line text-subtle hidden rounded border px-1.5 text-[0.7rem] font-medium xl:inline"
        >
          Ctrl K
        </kbd>
      </Button>
      {mounted ? <PaletteDialog open={open} onOpenChange={show} /> : null}
    </>
  );
};
