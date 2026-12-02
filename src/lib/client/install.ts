'use client';

/** What this device can do about saving the site as an app. */

type InstallEvent = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  interface Window {
    nhcInstall?: InstallEvent | null;
  }
}

export type Device =
  /** Already running as an app. */
  | 'installed'
  /** The browser has offered to install: one button does it. */
  | 'ready'
  /** An app's own browser (WhatsApp, Facebook, Instagram), which cannot save apps. */
  | 'in-app'
  | 'ios'
  | 'samsung'
  | 'firefox'
  | 'android'
  | 'desktop'
  /** On the server, and until the page has started. */
  | 'unknown';

export const subscribeInstall = (onChange: () => void) => {
  const standalone = window.matchMedia('(display-mode: standalone)');
  window.addEventListener('nhc-install', onChange);
  standalone.addEventListener('change', onChange);
  return () => {
    window.removeEventListener('nhc-install', onChange);
    standalone.removeEventListener('change', onChange);
  };
};

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const readDevice = (): Device => {
  if (isStandalone()) return 'installed';
  if (window.nhcInstall) return 'ready';
  const agent = navigator.userAgent;
  // iPads say they are Macs, but no Mac has a touch screen.
  const ios =
    /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
  if (
    /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|musical_ly/.test(agent) ||
    /Android.*; wv\)/.test(agent)
  ) {
    return 'in-app';
  }
  if (ios) return 'ios';
  if (/Android/.test(agent)) {
    if (/SamsungBrowser/.test(agent)) return 'samsung';
    return /Firefox/.test(agent) ? 'firefox' : 'android';
  }
  return 'desktop';
};

export const serverDevice = (): Device => 'unknown';

/** Shows the browser's own question. True when the person said yes. */
export const install = async (): Promise<boolean> => {
  const offer = window.nhcInstall;
  if (!offer) return false;
  await offer.prompt();
  const { outcome } = await offer.userChoice;
  // An offer can be used once, whatever the answer.
  window.nhcInstall = null;
  window.dispatchEvent(new Event('nhc-install'));
  return outcome === 'accepted';
};

// ── "Not now", remembered for a month on this device ────────────────────────

const LATER_KEY = 'nhc-install-later';
const LATER_MS = 30 * 86_400_000;

export const saidLater = (): boolean => {
  try {
    const at = Number(window.localStorage.getItem(LATER_KEY));
    return Number.isFinite(at) && Date.now() - at < LATER_MS;
  } catch {
    return false;
  }
};

export const sayLater = (): void => {
  try {
    window.localStorage.setItem(LATER_KEY, String(Date.now()));
  } catch {
    // It will simply be offered again.
  }
  window.dispatchEvent(new Event('nhc-install'));
};
