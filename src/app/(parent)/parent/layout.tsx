import { cookies } from 'next/headers';
import { ViewTransition } from 'react';

import { Crest } from '@/components/site/crest';
import { IntentLink } from '@/components/site/intent-link';
import { PortalTabs } from '@/components/site/portal-tabs';
import { SignOutButton } from '@/components/site/sign-out-button';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { appMetadata } from '@/lib/app-metadata';
import { requireParentPage } from '@/lib/auth/guards';
import { resolveTheme, THEME_COOKIE } from '@/lib/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { getSiteTheme } from '@/server/site-settings';
import { FRAME } from '@/components/ui/surface';
import { cn } from '@/lib/utils';

export const generateMetadata = async () => ({
  ...(await appMetadata('parents')),
  robots: { index: false, follow: false },
});

/** Parent portal shell. Every page below re-checks the session and the child link. */
export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const [guardian, school, store, siteTheme] = await Promise.all([
    requireParentPage(),
    getSchoolProfile(),
    cookies(),
    getSiteTheme(),
  ]);
  const theme = resolveTheme(store.get(THEME_COOKIE)?.value, siteTheme).choice;

  return (
    <>
      <header className={cn(FRAME, 'sticky top-0 z-40 pt-3')}>
        <nav
          aria-label="Parent portal"
          className="glass-strong shadow-depth flex items-center justify-between gap-2 rounded-xl py-2 pr-2 pl-3"
        >
          <IntentLink href="/parent" className="flex min-h-11 items-center gap-2.5 rounded-md pr-2">
            <Crest size={32} />
            <span className="flex flex-col leading-tight">
              <span className="text-fg text-sm font-bold">{school.shortName} parents</span>
              <span className="text-subtle text-xs">{guardian.fullName}</span>
            </span>
          </IntentLink>
          <div className="flex items-center gap-1">
            <IntentLink
              href="/parent"
              className="nav-weight text-muted hover:text-fg hidden min-h-11 items-center rounded-md px-3 text-sm sm:inline-flex"
            >
              My children
            </IntentLink>
            <IntentLink
              href="/parent/account"
              className="nav-weight text-muted hover:text-fg hidden min-h-11 items-center rounded-md px-3 text-sm sm:inline-flex"
            >
              Account
            </IntentLink>
            {siteTheme.visitorsCanSwitch ? <ThemeToggle initial={theme} /> : null}
            <SignOutButton endpoint="/api/auth/parent/logout" compact />
          </div>
        </nav>
      </header>
      <ViewTransition default="page-enter">
        <main id="main" tabIndex={-1} className={cn(FRAME, 'pt-10 pb-32 outline-none sm:pb-20')}>
          {children}
        </main>
      </ViewTransition>
      <PortalTabs
        label="Parent portal menu"
        tabs={[
          { href: '/parent', label: 'My children', icon: 'children' },
          { href: '/parent/account', label: 'Account', icon: 'account' },
          { href: '/', label: 'School website', icon: 'website' },
        ]}
      />
    </>
  );
}
