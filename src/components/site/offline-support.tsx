'use client';

import { WifiOff } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

/**
 * Registers the service worker (production builds only, so development
 * always sees fresh code) and says plainly when the page may be a saved copy.
 */
export const OfflineSupport = () => {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Offline support is an extra; the site works without it.
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);

  if (online) return null;
  return (
    <div
      role="status"
      className="no-print bg-warning-soft text-fg border-warning/40 fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 border-b px-4 py-2 text-sm font-medium backdrop-blur-none"
    >
      <WifiOff aria-hidden size={16} strokeWidth={1.75} />
      You are offline. This may be a saved copy of the page.
    </div>
  );
};
