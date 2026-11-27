/**
 * Empties the service worker's private cache (saved report cards and
 * timetables). Called at every sign-in and sign-out so a shared phone never
 * shows one account's saved pages to the next person.
 */
export const clearPrivateCache = async (): Promise<void> => {
  try {
    if ('caches' in window) await caches.delete('nhc-private');
    navigator.serviceWorker?.controller?.postMessage({ type: 'clear-private' });
  } catch {
    // Storage can be blocked (private browsing); nothing was saved then.
  }
};
