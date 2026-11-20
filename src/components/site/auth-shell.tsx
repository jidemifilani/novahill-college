import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

import { Card, Eyebrow } from '@/components/ui/surface';

import { Crest } from './crest';

/** Centred glass card used by every sign-in and password screen. */
export const AuthShell = ({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) => (
  <main
    id="main"
    className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12"
  >
    <Link
      href="/"
      className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
    >
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Back to the website
    </Link>
    <Card holo className="rise-in flex flex-col gap-6 rounded-xl p-6 sm:p-8">
      <div className="flex flex-col gap-3">
        <Crest size={44} />
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="text-title text-fg">{title}</h1>
        {description ? <div className="text-muted text-sm">{description}</div> : null}
      </div>
      {children}
    </Card>
    {footer ? <div className="text-muted text-center text-sm">{footer}</div> : null}
  </main>
);
