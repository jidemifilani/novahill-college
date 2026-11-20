'use client';

import { useEffect } from 'react';

/**
 * Ambient, privacy-safe adaptation (CLAUDE.md section 1.2). It reads only
 * signals the browser already exposes and never anything biometric:
 *
 *  - local time of day shifts the accent hue from 220 (morning) to 260 (night)
 *  - low-end hardware or Save-Data turns off backdrop blur (section 8)
 *  - a hidden tab pauses ambient motion (section 5)
 *  - optionally, AmbientLightSensor nudges the hue cooler in bright light,
 *    behind NEXT_PUBLIC_FEATURE_AMBIENT_LIGHT and only where supported
 *
 * It renders nothing; it only sets attributes and one CSS variable.
 */

const hueForHour = (hour: number): number => {
  // 06:00 -> 220, 18:00 -> 260, wrapping smoothly through the night.
  const t = (Math.cos(((hour - 18) / 24) * Math.PI * 2) + 1) / 2;
  return Math.round(220 + t * 40);
};

type SensorLike = {
  illuminance: number;
  start: () => void;
  stop: () => void;
  addEventListener: (type: string, fn: () => void) => void;
};

export const AmbientController = () => {
  useEffect(() => {
    const root = document.documentElement;

    const applyHue = () => {
      const now = new Date();
      root.style.setProperty(
        '--accent-h',
        String(hueForHour(now.getHours() + now.getMinutes() / 60)),
      );
    };
    applyHue();
    const hueTimer = window.setInterval(applyHue, 10 * 60 * 1000);

    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    const lowEnd = (nav.hardwareConcurrency ?? 8) <= 4 || nav.connection?.saveData === true;
    if (lowEnd) root.setAttribute('data-lowend', '');

    const onVisibility = () => {
      if (document.hidden) root.setAttribute('data-hidden', '');
      else root.removeAttribute('data-hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);

    let sensor: SensorLike | null = null;
    if (
      process.env.NEXT_PUBLIC_FEATURE_AMBIENT_LIGHT === 'true' &&
      'AmbientLightSensor' in window
    ) {
      try {
        const Sensor = (
          window as unknown as {
            AmbientLightSensor: new (options: { frequency: number }) => SensorLike;
          }
        ).AmbientLightSensor;
        sensor = new Sensor({ frequency: 0.2 });
        sensor.addEventListener('reading', () => {
          if (!sensor) return;
          const bright = Math.min(1, sensor.illuminance / 1000);
          const base = hueForHour(new Date().getHours());
          root.style.setProperty('--accent-h', String(Math.round(base - bright * 10)));
        });
        sensor.start();
      } catch {
        sensor = null;
      }
    }

    return () => {
      window.clearInterval(hueTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      sensor?.stop();
    };
  }, []);

  return null;
};
