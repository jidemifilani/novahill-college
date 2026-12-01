import { cookies } from 'next/headers';
import { ViewTransition } from 'react';

import { AnnouncementBar } from '@/components/site/announcement-bar';
import { DemoNotice } from '@/components/site/demo-notice';
import { SiteAnalytics } from '@/components/site/site-analytics';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { resolveTheme, THEME_COOKIE } from '@/lib/theme';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { getContentSettings, getSiteTheme } from '@/server/site-settings';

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
  const [school, store, lite, siteTheme, settings] = await Promise.all([
    getSchoolProfile(),
    cookies(),
    isLiteRequest(),
    getSiteTheme(),
    getContentSettings(),
  ]);
  const menu = settings.menu.filter((item) => item.visible);
  const theme = resolveTheme(store.get(THEME_COOKIE)?.value, siteTheme).choice;

  return (
    <>
      {settings.visibility === 'demo' ? <DemoNotice /> : null}
      <AnnouncementBar announcement={settings.announcement} />
      <SiteHeader
        schoolName={school.schoolName}
        theme={siteTheme.visitorsCanSwitch ? theme : null}
        menu={menu}
      />
      <ViewTransition default="page-enter">
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </ViewTransition>
      <SiteFooter school={school} lite={lite} menu={menu} footer={settings.footer} />
      {modal}
      <SiteAnalytics />
    </>
  );
}
