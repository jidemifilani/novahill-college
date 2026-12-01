import { Info } from 'lucide-react';

import { FRAME } from '@/components/ui/surface';
import { cn } from '@/lib/utils';

import { TONE_CLASSES } from './announcement-tones';

/**
 * Shown on every public page while Content settings says the site is a
 * demonstration, so nobody takes the sample school for a real one.
 */
export const DemoNotice = () => (
  <aside aria-label="About this website" className={TONE_CLASSES.dark}>
    <p
      className={cn(
        FRAME,
        'text-fg flex items-center justify-center gap-2 py-2.5 text-center text-sm font-medium',
      )}
    >
      <Info aria-hidden size={16} strokeWidth={1.75} className="hidden shrink-0 sm:block" />
      Demonstration website. The school, people and fees are examples, so please do not enter real
      personal details.
    </p>
  </aside>
);
