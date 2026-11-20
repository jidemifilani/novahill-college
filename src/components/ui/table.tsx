import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

/**
 * Semantic tables inside a glass container. Wide tables scroll inside their
 * container, never the page (no horizontal page scroll on phones).
 */

export const Table = ({
  children,
  caption,
  className,
}: {
  children: ReactNode;
  caption: string;
  className?: string;
}) => (
  <div className={cn('glass overflow-x-auto rounded-lg', className)}>
    <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      {children}
    </table>
  </div>
);

export const Th = ({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    scope="col"
    className={cn(
      'text-subtle border-line border-b px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap uppercase',
      className,
    )}
    {...props}
  />
);

export const Td = ({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('border-line text-fg border-b px-4 py-3 align-middle', className)} {...props} />
);

export const Tr = ({ children, className }: { children: ReactNode; className?: string }) => (
  <tr
    className={cn(
      'hover:bg-glass-strong transition-colors duration-150 last:[&>td]:border-b-0',
      className,
    )}
  >
    {children}
  </tr>
);

/** Server-rendered pagination as links, so it works without JavaScript. */
export const Pagination = ({
  page,
  totalPages,
  hrefFor,
  total,
  noun,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  total: number;
  noun: string;
}) => (
  <nav
    aria-label="Pagination"
    className="flex flex-wrap items-center justify-between gap-3 text-sm"
  >
    <p className="text-muted">
      {total} {noun}
      {totalPages > 1 ? ` · page ${page} of ${totalPages}` : ''}
    </p>
    {totalPages > 1 ? (
      <div className="flex gap-2">
        {page > 1 ? (
          <Link
            href={hrefFor(page - 1)}
            className="glass press text-fg inline-flex min-h-11 items-center gap-1 rounded-md px-3"
          >
            <ChevronLeft aria-hidden size={16} strokeWidth={1.75} /> Previous
          </Link>
        ) : null}
        {page < totalPages ? (
          <Link
            href={hrefFor(page + 1)}
            className="glass press text-fg inline-flex min-h-11 items-center gap-1 rounded-md px-3"
          >
            Next <ChevronRight aria-hidden size={16} strokeWidth={1.75} />
          </Link>
        ) : null}
      </div>
    ) : null}
  </nav>
);
