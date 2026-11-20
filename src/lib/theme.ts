/**
 * Theme preference lives in a cookie so the server renders the right theme in
 * the first byte of HTML: no inline script, no flash, nothing for the CSP
 * nonce to cover. Absent means "follow the operating system" (dark by default).
 */

export const THEME_COOKIE = 'nhc-theme';

export type ThemeChoice = 'light' | 'dark' | 'system';

export const themeAttribute = (stored: string | undefined): 'light' | 'dark' | undefined =>
  stored === 'light' || stored === 'dark' ? stored : undefined;
