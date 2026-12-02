import { cookies } from 'next/headers';
import { ViewTransition } from 'react';

import { Crest } from '@/components/site/crest';
import { IntentLink } from '@/components/site/intent-link';
import { PortalTabs } from '@/components/site/portal-tabs';
import { SignOutButton } from '@/components/site/sign-out-button';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { appMetadata } from '@/lib/app-metadata';
import { requireStudentPage } from '@/lib/auth/guards';
import { resolveTheme, THEME_COOKIE } from '@/lib/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { getSiteTheme } from '@/server/site-settings';
import { FRAME } from '@/components/ui/surface';
import { cn } from '@/lib/utils';

export const generateMetadata = () => appMetadata('students');

/** Student portal shell. Every page below re-checks the student session. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [student, school, store, siteTheme] = await Promise.all([
    requireStudentPage({ allowPasswordChange: true }),
    getSchoolProfile(),
    cookies(),
    getSiteTheme(),
  ]);
  const theme = resolveTheme(store.get(THEME_COOKIE)?.value, siteTheme).choice;

  return (
    <>
      <header className={cn(FRAME, 'sticky top-0 z-40 pt-3')}>
        <nav
          aria-label="Portal"
          className="glass-strong shadow-depth flex items-center justify-between gap-2 rounded-xl py-2 pr-2 pl-3"
        >
          <IntentLink href="/portal" className="flex min-h-11 items-center gap-2.5 rounded-md pr-2">
            <Crest size={32} />
            <span className="flex flex-col leading-tight">
              <span className="text-fg text-sm font-bold">{school.shortName} portal</span>
              <span className="text-subtle text-xs">{student.fullName}</span>
            </span>
          </IntentLink>
          <div className="flex items-center gap-1">
            <IntentLink
              href="/portal"
              className="nav-weight text-muted hover:text-fg hidden min-h-11 items-center rounded-md px-3 text-sm sm:inline-flex"
            >
              Overview
            </IntentLink>
            <IntentLink
              href="/portal/account"
              className="nav-weight text-muted hover:text-fg hidden min-h-11 items-center rounded-md px-3 text-sm sm:inline-flex"
            >
              Account
            </IntentLink>
            {siteTheme.visitorsCanSwitch ? <ThemeToggle initial={theme} /> : null}
            <SignOutButton endpoint="/api/auth/student/logout" compact />
          </div>
        </nav>
      </header>
      <ViewTransition default="page-enter">
        <main id="main" tabIndex={-1} className={cn(FRAME, 'pt-10 pb-32 outline-none sm:pb-20')}>
          {children}
        </main>
      </ViewTransition>
      <PortalTabs
        label="Student portal menu"
        tabs={[
          { href: '/portal', label: 'Overview', icon: 'home' },
          { href: '/portal/timetable', label: 'Timetable', icon: 'timetable' },
          { href: '/portal/homework', label: 'Homework', icon: 'homework' },
          { href: '/portal/clubs', label: 'Clubs', icon: 'clubs' },
          { href: '/portal/account', label: 'Account', icon: 'account' },
        ]}
      />
    </>
  );
}
