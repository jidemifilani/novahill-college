'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

/**
 * Toasts (Sonner) without Sonner in every page's first download.
 *
 * The toaster mounts when the browser is idle, well before anyone finishes a
 * form. `toast.success` / `toast.error` keep Sonner's API; if one is raised
 * before the toaster is ready, it mounts it at once and waits for it, so no
 * success or error message is ever lost (CLAUDE.md principle 04).
 */

const LazyToaster = dynamic(() => import('./toaster').then((module) => module.Toaster), {
  ssr: false,
});

let markReady: () => void = () => undefined;
const ready = new Promise<void>((resolve) => {
  markReady = resolve;
});
let mountNow: (() => void) | null = null;

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

export const ToastProvider = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    mountNow = () => setShow(true);
    const idle = window as IdleWindow;
    if (idle.requestIdleCallback) {
      const handle = idle.requestIdleCallback(() => setShow(true), { timeout: 2500 });
      return () => idle.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(() => setShow(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return show ? <LazyToaster onReady={markReady} /> : null;
};

type ToastOptions = {
  description?: string;
  /** One button in the message, e.g. Undo. The message stays longer when it has one. */
  action?: { label: string; onClick: () => void };
};

const raise = async (kind: 'success' | 'error', message: string, options?: ToastOptions) => {
  mountNow?.();
  const [{ toast: sonner }] = await Promise.all([import('sonner'), ready]);
  sonner[kind](message, options?.action ? { ...options, duration: 12_000 } : options);
};

export const toast = {
  success: (message: string, options?: ToastOptions) => void raise('success', message, options),
  error: (message: string, options?: ToastOptions) => void raise('error', message, options),
};
