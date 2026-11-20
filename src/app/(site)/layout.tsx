import { cookies } from 'next/headers';
import { ViewTransition } from 'react';

import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { THEME_COOKIE, themeAttribute } from '@/lib/theme';
import { getSchoolProfile } from '@/server/settings-service';

/** Public website shell: floating header, morphing page content, footer. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [school, store] = await Promise.all([getSchoolProfile(), cookies()]);
  const theme = themeAttribute(store.get(THEME_COOKIE)?.value) ?? 'system';

  return (
    <>
      <SiteHeader schoolName={school.schoolName} theme={theme} />
      <ViewTransition default="page-enter">
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </ViewTransition>
      <SiteFooter school={school} />
    </>
  );
}
