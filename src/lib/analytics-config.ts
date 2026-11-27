/**
 * Plausible settings, shared by the proxy (to allow the event endpoint in the
 * CSP) and the site layout (to load the script). Off unless a domain is set.
 * The "manual" build is used so page views are sent only from the public
 * website, never from the portal, parent area or staff pages.
 */

export const DEFAULT_PLAUSIBLE_SRC = 'https://plausible.io/js/script.manual.js';

export type AnalyticsConfig = { domain: string; src: string; origin: string };

export const analyticsConfig = (
  domain: string | undefined,
  src: string | undefined,
): AnalyticsConfig | null => {
  const site = domain?.trim();
  if (!site) return null;
  const url = src?.trim() || DEFAULT_PLAUSIBLE_SRC;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return { domain: site, src: parsed.toString(), origin: parsed.origin };
  } catch {
    return null;
  }
};
