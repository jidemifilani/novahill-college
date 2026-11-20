import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

/** Staff page heading: back link, the page's one h1, a description and actions. */
export const AdminPageHeader = ({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) => (
  <div className="mb-6 flex flex-col gap-3">
    {back ? (
      <Link
        href={back.href}
        transitionTypes={['nav-back']}
        className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
      >
        <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> {back.label}
      </Link>
    ) : null}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-headline text-fg">{title}</h1>
        {description ? <div className="text-muted max-w-3xl">{description}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  </div>
);
