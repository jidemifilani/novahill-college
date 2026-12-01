import type { ContentSettings } from '@/lib/content-settings';

/** The announcement bar's colours, shared with its preview in the staff area. */
export const TONE_CLASSES: Record<ContentSettings['announcement']['tone'], string> = {
  highlight: 'scheme-sun bg-sun',
  brand: 'bg-accent text-on-accent',
  dark: 'scheme-dark bg-ink',
};
