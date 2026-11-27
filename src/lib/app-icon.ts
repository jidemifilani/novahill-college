/**
 * The crest as app icons for the installed web app (recommendation 44). The
 * same drawing as src/app/icon.svg. "maskable" fills the whole square and
 * keeps the crest inside the central safe zone, because Android crops icons
 * to a circle or squircle.
 */

const CREST =
  '<path d="M20 5 32 9.6v9.2c0 7.1-5 12.9-12 15.1C13 31.7 8 25.9 8 18.8V9.6L20 5Z" fill="#26346f" stroke="#7d93ff" stroke-width="1.75"/>' +
  '<path d="M13 23.5c1.7-4.3 4.1-6.4 7-6.4s5.3 2.1 7 6.4" stroke="#f2c76b" stroke-width="2" stroke-linecap="round"/>' +
  '<circle cx="20" cy="12.8" r="2.1" fill="#f2c76b"/>';

export const APP_ICON_VARIANTS = {
  '192': { size: 192, maskable: false },
  '512': { size: 512, maskable: false },
  'maskable-512': { size: 512, maskable: true },
  'apple-180': { size: 180, maskable: true },
} as const;

export type AppIconVariant = keyof typeof APP_ICON_VARIANTS;

export const isAppIconVariant = (value: string): value is AppIconVariant =>
  Object.hasOwn(APP_ICON_VARIANTS, value);

export const appIconSvg = (variant: AppIconVariant): string => {
  const { size, maskable } = APP_ICON_VARIANTS[variant];
  // Maskable: full-bleed background, crest scaled to 62% around the centre.
  const body = maskable
    ? `<rect width="40" height="40" fill="#141a2e"/><g transform="translate(7.6 7.9) scale(0.62)">${CREST}</g>`
    : `<rect width="40" height="40" rx="10" fill="#141a2e"/>${CREST}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none">${body}</svg>`;
};
