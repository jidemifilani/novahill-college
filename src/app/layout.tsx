import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { cookies, headers } from 'next/headers';

import { MotionProvider } from '@/components/motion/motion-provider';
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
 * Inter is the one variable font (CLAUDE.md section 1.3), self-hosted by
 * next/font. latin-ext carries the naira sign and ṣ; vietnamese carries the
 * dot-below letters ẹ and ọ used in Yoruba names. Without them those
 * characters would fall back to a system font mid-word.
 */
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  variable: '--font-inter',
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
    { media: '(prefers-color-scheme: dark)', color: '#0d1220' },
    { media: '(prefers-color-scheme: light)', color: '#f3f5fa' },
  ],
};

const RootLayout = async ({ children }: { children: React.ReactNode }) => {
  const theme = themeAttribute((await cookies()).get(THEME_COOKIE)?.value);
  const lite = await isLiteRequest();
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang="en-NG"
      className={inter.variable}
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
        {/* Without JavaScript, scroll-reveal content is simply shown. */}
        <noscript>
          <style>{'[data-reveal]{opacity:1!important;transform:none!important}'}</style>
        </noscript>
        <div className="ambient-backdrop" aria-hidden />
        <MotionProvider nonce={nonce}>{children}</MotionProvider>
        <ToastProvider />
        <AmbientController />
        <OfflineSupport />
      </body>
    </html>
  );
};

export default RootLayout;
