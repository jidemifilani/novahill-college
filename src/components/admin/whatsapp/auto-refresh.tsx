'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Fetches new messages every few seconds while the page is being looked at. */
export const AutoRefresh = ({ seconds = 10 }: { seconds?: number }) => {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(timer);
  }, [router, seconds]);
  return null;
};
