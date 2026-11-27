import { headers } from 'next/headers';
import Script from 'next/script';

import { analyticsConfig } from '@/lib/analytics-config';
import { serverEnv } from '@/lib/env';

import { AnalyticsPageviews } from './analytics-pageviews';

/** Cookieless Plausible on the public website only; renders nothing when off. */
export const SiteAnalytics = async () => {
  const config = analyticsConfig(serverEnv.PLAUSIBLE_DOMAIN, serverEnv.PLAUSIBLE_SCRIPT_URL);
  if (!config) return null;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <Script src={config.src} data-domain={config.domain} strategy="afterInteractive" nonce={nonce} />
      <AnalyticsPageviews />
    </>
  );
};
