'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';

import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="mx-auto flex min-h-[80dvh] max-w-xl items-center px-4">
      <Card className="flex w-full flex-col items-center gap-4 p-10 text-center">
        <span className="bg-danger-soft text-danger grid size-14 place-items-center rounded-full">
          <TriangleAlert aria-hidden size={24} strokeWidth={1.75} />
        </span>
        <h1 className="text-title text-fg">Something went wrong on our side</h1>
        <p className="text-muted">
          This page could not load. Your information is safe. Try again, and if it keeps happening
          please contact the school office.
          {error.digest ? (
            <span className="text-subtle mt-2 block text-xs">Reference: {error.digest}</span>
          ) : null}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={reset}>
            <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Try again
          </Button>
          <Link href="/" className={buttonClasses('secondary', 'md')}>
            Home page
          </Link>
        </div>
      </Card>
    </main>
  );
}
