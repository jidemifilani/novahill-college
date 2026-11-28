import { cookies } from 'next/headers';
import { ViewTransition } from 'react';

import { SiteAnalytics } from '@/components/site/site-analytics';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { THEME_COOKIE, themeAttribute } from '@/lib/theme';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';

/**
 * Public website shell: floating header, morphing page content, footer, and
 * the pop-out slot (`@modal`): news stories and vacancies opened from a list
 * appear in a panel over it instead of replacing the page.
 */
export default async function SiteLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const [school, store, lite] = await Promise.all([getSchoolProfile(), cookies(), isLiteRequest()]);
  const theme = themeAttribute(store.get(THEME_COOKIE)?.value) ?? 'system';

  return (
    <>
      <SiteHeader schoolName={school.schoolName} theme={theme} />
      <ViewTransition default="page-enter">
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </ViewTransition>
      <SiteFooter school={school} lite={lite} />
      {modal}
      <SiteAnalytics />
    </>
  );
}
