import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';

import { Card, Section } from '@/components/ui/surface';

export const metadata: Metadata = { title: 'You are offline', robots: { index: false } };

/**
 * Shown by the service worker when a page is not saved on this device and the
 * network is unavailable. Kept free of data so it can be stored at install.
 */
export default function OfflinePage() {
  return (
    <Section className="pt-14 pb-16 sm:pt-20">
      <Card className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
        <WifiOff aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
        <h1 className="text-headline text-fg">You are offline</h1>
        <p className="text-muted">
          This page is not saved on your phone yet. Check your data or Wi-Fi and try again.
        </p>
        <p className="text-muted text-sm">
          Pages you have opened before, including your child&apos;s latest report card and
          timetable, still open without a connection.
        </p>
      </Card>
    </Section>
  );
}
