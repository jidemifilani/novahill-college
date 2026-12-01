import Link from 'next/link';
import { Download, Search } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Filters for list pages, built from plain links and a GET form, so they
 * work before JavaScript loads and every filtered view has its own URL.
 */

export const FilterPills = ({
  label,
  options,
  active,
}: {
  label: string;
  options: { value: string | undefined; label: string; href: string; count?: number | undefined }[];
  active: string | undefined;
}) => (
  <nav aria-label={label}>
    <ul className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isActive = option.value === active;
        return (
          <li key={option.value ?? 'all'}>
            <Link
              href={option.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'press nav-weight inline-flex min-h-11 items-center gap-2 rounded-(--radius-control) px-4 text-sm',
                isActive ? 'bg-accent text-on-accent' : 'glass text-muted hover:text-fg',
              )}
            >
              {option.label}
              {option.count !== undefined ? (
                <span className="tabular-nums opacity-80">{option.count}</span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  </nav>
);

export const SearchBox = ({
  action,
  defaultValue,
  placeholder,
  hidden,
}: {
  action: string;
  defaultValue?: string | undefined;
  placeholder: string;
  hidden?: Record<string, string | undefined>;
}) => (
  <form action={action} method="get" role="search" className="flex w-full max-w-md gap-2">
    {Object.entries(hidden ?? {}).map(([name, value]) =>
      value ? <input key={name} type="hidden" name={name} value={value} /> : null,
    )}
    <label className="sr-only" htmlFor={`search-${action}`}>
      {placeholder}
    </label>
    <div className="relative flex-1">
      <Search
        aria-hidden
        size={16}
        strokeWidth={1.75}
        className="text-subtle pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
      />
      <input
        id={`search-${action}`}
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="border-line-strong bg-canvas-raised text-fg placeholder:text-subtle focus-visible:border-accent focus-visible:ring-accent/40 min-h-11 w-full rounded-md border pr-3 pl-10 text-base outline-none focus-visible:ring-2"
      />
    </div>
    <button type="submit" className={buttonClasses('secondary', 'md')}>
      Search
    </button>
  </form>
);

/** A CSV download is a plain GET link: the browser sends the session cookie. */
export const ExportLink = ({ href, label = 'Export CSV' }: { href: string; label?: string }) => (
  <a href={href} className={buttonClasses('secondary', 'sm')} download>
    <Download aria-hidden size={16} strokeWidth={1.75} /> {label}
  </a>
);
