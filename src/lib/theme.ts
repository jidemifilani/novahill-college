import type { SiteTheme } from '@/lib/site-theme/theme';

/**
 * A visitor's light or dark choice lives in a cookie so the server renders the
 * right one in the first byte of HTML: no inline script, no flash, nothing for
 * the CSP nonce to cover. Without a choice of their own they get the school's
 * default (Website -> Site theme), which is usually "follow the device".
 */

export const THEME_COOKIE = 'nhc-theme';

export type ThemeChoice = 'light' | 'dark' | 'system';

const isChoice = (value: string | undefined): value is ThemeChoice =>
  value === 'light' || value === 'dark' || value === 'system';

export const resolveTheme = (
  stored: string | undefined,
  site: Pick<SiteTheme, 'mode' | 'visitorsCanSwitch'>,
): { choice: ThemeChoice; attribute: 'light' | 'dark' | undefined } => {
  const own = site.visitorsCanSwitch && isChoice(stored) ? stored : undefined;
  const choice = own ?? (site.mode === 'device' ? 'system' : site.mode);
  return { choice, attribute: choice === 'system' ? undefined : choice };
};
