'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

type Queue = ((...args: unknown[]) => void) & { q?: unknown[][] };

/**
 * Sends one page view per public page. It lives in the public site layout,
 * so moving into the portal or staff area unmounts it and stops tracking.
 * Only the path is sent; query strings (which may hold a reference number)
 * are left out.
 */
export const AnalyticsPageviews = () => {
  const pathname = usePathname();

  useEffect(() => {
    const target = window as Window & { plausible?: Queue };
    // Queue calls made before the script arrives; Plausible replays them.
    target.plausible ??= Object.assign(
      (...args: unknown[]) => {
        (target.plausible!.q ??= []).push(args);
      },
      { q: [] as unknown[][] },
    );
    target.plausible('pageview', { u: `${window.location.origin}${pathname}` });
  }, [pathname]);

  return null;
};
