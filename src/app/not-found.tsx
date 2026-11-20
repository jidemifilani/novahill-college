import { Compass } from 'lucide-react';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-[80dvh] max-w-xl items-center px-4">
      <Card holo className="flex w-full flex-col items-center gap-4 p-10 text-center">
        <span className="bg-accent-soft text-accent-text grid size-14 place-items-center rounded-full">
          <Compass aria-hidden size={24} strokeWidth={1.75} />
        </span>
        <h1 className="text-headline text-fg">We could not find that page</h1>
        <p className="text-muted">
          The link may be old, or the page may have moved. Try the home page or search with Ctrl K.
        </p>
        <Link href="/" className={buttonClasses('primary', 'md')}>
          Go to the home page
        </Link>
      </Card>
    </main>
  );
}
