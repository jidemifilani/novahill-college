import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Accordion on native <details>/<summary>: keyboard support (Enter and
 * Space), the expanded state for screen readers and "one open at a time"
 * (the shared `name`) come from the browser, with no JavaScript at all. The
 * answer rises in over 240 ms (CLAUDE.md 2.1); reduced motion removes it.
 */
export const Accordion = ({
  items,
  name = 'accordion',
}: {
  items: { id: string; question: string; answer: ReactNode }[];
  /** Groups the items so opening one closes the others. Unique per page. */
  name?: string;
}) => (
  <div className="flex flex-col gap-3">
    {items.map((item) => (
      <details key={item.id} name={name} className="group glass overflow-hidden rounded-lg">
        <summary className="text-fg focus-visible:ring-accent flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          {item.question}
          <ChevronDown
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="text-muted ease-out-expo shrink-0 transition-transform duration-250 group-open:rotate-180"
          />
        </summary>
        <div className="text-muted px-5 pb-5 text-[0.9375rem] leading-relaxed group-open:animate-[rise-in_240ms_var(--ease-out-expo)]">
          {item.answer}
        </div>
      </details>
    ))}
  </div>
);
