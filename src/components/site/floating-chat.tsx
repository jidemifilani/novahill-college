'use client';

import { MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

/**
 * The floating chat link steps aside while the footer is on screen, so it
 * never covers a footer link or its focus ring (WCAG 2.4.11).
 */
export const FloatingChat = ({ href }: { href: string }) => {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setHidden(Boolean(entry?.isIntersecting)));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      className={cn(
        'no-print press focus-visible:ring-accent focus-visible:ring-offset-canvas bg-success text-canvas fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 inline-flex min-h-14 items-center gap-2 rounded-full px-5 font-semibold shadow-lg outline-none transition-[translate,opacity] duration-200 ease-out-expo focus-visible:ring-2 focus-visible:ring-offset-2',
        hidden && 'pointer-events-none translate-y-6 opacity-0',
      )}
    >
      <MessageCircle aria-hidden size={24} strokeWidth={1.75} />
      <span>
        Chat on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
      </span>
    </a>
  );
};
