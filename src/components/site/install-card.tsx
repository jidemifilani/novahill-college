'use client';

import { Download, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';

import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import {
  install,
  readDevice,
  saidLater,
  sayLater,
  serverDevice,
  subscribeInstall,
} from '@/lib/client/install';

/**
 * A quiet offer inside the portals to keep them on the phone. Not shown in
 * the app itself, on a computer, or for a month after "Not now". It comes
 * after the page's own content, so nothing moves when it appears.
 */
export const InstallCard = ({ name, page }: { name: string; page: string }) => {
  const device = useSyncExternalStore(subscribeInstall, readDevice, serverDevice);
  const later = useSyncExternalStore(subscribeInstall, saidLater, () => true);
  const [busy, setBusy] = useState(false);
  if (later || device === 'unknown' || device === 'installed' || device === 'desktop') return null;

  return (
    <Card as="section" aria-labelledby="install-heading" className="flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <span className="bg-accent-soft text-accent-text grid size-12 shrink-0 place-items-center rounded-full">
          <Smartphone aria-hidden size={24} strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="install-heading" className="text-fg text-lg font-semibold">
            Keep {name} on your phone
          </h2>
          <p className="text-muted">
            Save it like an app: one tap from your home screen, and the pages you have opened still
            work without data.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {device === 'ready' ? (
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const yes = await install();
              setBusy(false);
              if (yes) toast.success(`${name} is being added to your phone`);
              else sayLater();
            }}
          >
            <Download aria-hidden size={16} strokeWidth={1.75} /> Install the app
          </Button>
        ) : (
          <Link href={page} className={buttonClasses('primary', 'md')}>
            Show me how
          </Link>
        )}
        <Button variant="ghost" onClick={sayLater}>
          Not now
        </Button>
      </div>
    </Card>
  );
};
