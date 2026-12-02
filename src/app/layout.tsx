import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans, Source_Serif_4 } from 'next/font/google';
import { cookies } from 'next/headers';

import { RevealController } from '@/components/motion/reveal-controller';
import { AmbientController } from '@/components/site/ambient-controller';
import { InstallCatcher } from '@/components/site/install-catcher';
import { OfflineSupport } from '@/components/site/offline-support';
import { ToastProvider } from '@/components/ui/toast';
import { serverEnv } from '@/lib/env';
import { recipeFor, themeCss, themeHex } from '@/lib/site-theme/theme';
import { resolveTheme, THEME_COOKIE } from '@/lib/theme';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { appIconVersion } from '@/server/site-images';
import { getContentSettings, getSiteTheme } from '@/server/site-settings';

import './globals.css';

/**
 * Root layout.
 *
 * Two variable fonts, self-hosted by next/font: Inter for text and Plus
 * Jakarta Sans for headings (the Campus Bright style). latin-ext carries the
 * naira sign and ṣ; vietnamese carries the dot-below letters ẹ and ọ used in
 * Yoruba names. Both fonts were checked for all of them (Outfit, the first
 * choice, has none), so no heading falls back to another font mid-word.
 */
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  variable: '--font-inter',
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  variable: '--font-jakarta',
});
// The "classic" heading font (Site theme). Checked for the same letters. Not
// preloaded: a browser downloads it only when the theme uses it.
const serif = Source_Serif_4({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  variable: '--font-serif',
  preload: false,
});

export const generateMetadata = async (): Promise<Metadata> => {
  const [school, settings, version] = await Promise.all([
    getSchoolProfile(),
    getContentSettings(),
    appIconVersion(),
  ]);
  return {
    metadataBase: new URL(serverEnv.APP_URL),
    title: {
      default: `${school.schoolName} | Secondary school in Lagos`,
      template: `%s | ${school.schoolName}`,
    },
    description:
      settings.sharing.description ||
      `${school.schoolName} is a co-educational secondary school (JSS 1 to SSS 3) in Lagos. ${school.motto}.`,
    // Drawn from the site theme and logo; the version changes when they do.
    icons: {
      icon: [{ url: `/app-icon/favicon?v=${version}`, type: 'image/png', sizes: '64x64' }],
      apple: [{ url: `/app-icon/apple-180?v=${version}`, type: 'image/png', sizes: '180x180' }],
    },
    ...(settings.visibility === 'public' ? {} : { robots: { index: false, follow: false } }),
    applicationName: school.schoolName,
    // Installed-app look on iPhones; the manifest covers everything else.
    appleWebApp: { capable: true, title: school.schoolName, statusBarStyle: 'black-translucent' },
    formatDetection: { telephone: false },
    openGraph: { type: 'website', siteName: school.schoolName, locale: 'en_NG' },
    twitter: { card: 'summary_large_image' },
    // Search Console and Bing Webmaster ownership checks (recommendation 14).
    verification: {
      ...(serverEnv.GOOGLE_SITE_VERIFICATION ? { google: serverEnv.GOOGLE_SITE_VERIFICATION } : {}),
      ...(serverEnv.BING_SITE_VERIFICATION
        ? { other: { 'msvalidate.01': serverEnv.BING_SITE_VERIFICATION } }
        : {}),
    },
  };
};

export const generateViewport = async (): Promise<Viewport> => {
  const colours = themeHex(await getSiteTheme());
  return {
    width: 'device-width',
    initialScale: 1,
    // Pinch-zoom stays enabled: blocking it fails WCAG 1.4.4.
    themeColor: [
      { media: '(prefers-color-scheme: dark)', color: colours.darkCanvas },
      { media: '(prefers-color-scheme: light)', color: colours.lightCanvas },
    ],
  };
};

const RootLayout = async ({ children }: { children: React.ReactNode }) => {
  const [store, siteTheme, lite] = await Promise.all([cookies(), getSiteTheme(), isLiteRequest()]);
  const theme = resolveTheme(store.get(THEME_COOKIE)?.value, siteTheme).attribute;
  // Empty for the original theme. Built from fixed lists and numbers only
  // (lib/site-theme), so nothing a person typed reaches the page.
  const sheet = themeCss(siteTheme);

  return (
    <html
      lang="en-NG"
      className={`${inter.variable} ${jakarta.variable} ${serif.variable}`}
      {...(theme ? { 'data-theme': theme } : {})}
      {...(lite ? { 'data-lite': '' } : {})}
      {...(siteTheme.motion === 'calm' ? { 'data-motion': 'calm' } : {})}
      data-brand-hue={recipeFor(siteTheme).brandHue}
      suppressHydrationWarning
    >
      {sheet ? (
        <head>
          <style id="site-theme" dangerouslySetInnerHTML={{ __html: sheet }} />
        </head>
      ) : null}
      <body>
        <InstallCatcher />
        <a
          href="#main"
          className="skip-link glass-strong text-fg rounded-md px-4 py-2 text-sm font-semibold"
        >
          Skip to main content
        </a>
        {children}
        <ToastProvider />
        <AmbientController />
        <OfflineSupport />
        <RevealController />
      </body>
    </html>
  );
};

export default RootLayout;
