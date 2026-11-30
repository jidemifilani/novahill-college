import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { cookies } from 'next/headers';

import { RevealController } from '@/components/motion/reveal-controller';
import { AmbientController } from '@/components/site/ambient-controller';
import { OfflineSupport } from '@/components/site/offline-support';
import { ToastProvider } from '@/components/ui/toast';
import { serverEnv } from '@/lib/env';
import { THEME_COOKIE, themeAttribute } from '@/lib/theme';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';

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

export const generateMetadata = async (): Promise<Metadata> => {
  const school = await getSchoolProfile();
  return {
    metadataBase: new URL(serverEnv.APP_URL),
    title: {
      default: `${school.schoolName} | Secondary school in Lagos`,
      template: `%s | ${school.schoolName}`,
    },
    description: `${school.schoolName} is a co-educational secondary school (JSS 1 to SSS 3) in Lagos. ${school.motto}.`,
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

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Pinch-zoom stays enabled: blocking it fails WCAG 1.4.4.
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0b1a12' },
    { media: '(prefers-color-scheme: light)', color: '#fdfefd' },
  ],
};

const RootLayout = async ({ children }: { children: React.ReactNode }) => {
  const theme = themeAttribute((await cookies()).get(THEME_COOKIE)?.value);
  const lite = await isLiteRequest();

  return (
    <html
      lang="en-NG"
      className={`${inter.variable} ${jakarta.variable}`}
      {...(theme ? { 'data-theme': theme } : {})}
      {...(lite ? { 'data-lite': '' } : {})}
      suppressHydrationWarning
    >
      <body>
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
