import { cookies } from 'next/headers';
import Link from 'next/link';
import { ExternalLink, UserRound } from 'lucide-react';
import { ViewTransition } from 'react';

import { AdminMobileNav, AdminSidebar, type AdminNavItem } from '@/components/admin/admin-nav';
import { Crest } from '@/components/site/crest';
import { SignOutButton } from '@/components/site/sign-out-button';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { appMetadata } from '@/lib/app-metadata';
import { requireStaffPage } from '@/lib/auth/guards';
import { db } from '@/lib/db';
import { can, canAny } from '@/lib/rbac/guard';
import type { PermissionKey } from '@/lib/rbac/permissions';
import { resolveTheme, THEME_COOKIE } from '@/lib/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { getSiteTheme } from '@/server/site-settings';
import { countWaitingChats } from '@/server/whatsapp/chats';

export const generateMetadata = async () => ({
  ...(await appMetadata('staff')),
  robots: { index: false, follow: false },
});

type NavDefinition = Omit<AdminNavItem, 'badge'> & { any: PermissionKey[] };

const NAV: NavDefinition[] = [
  {
    href: '/admin',
    label: 'Dashboard',
    icon: 'dashboard',
    section: 'Overview',
    any: ['dashboard.view'],
  },
  {
    href: '/admin/admissions',
    label: 'Admissions',
    icon: 'admissions',
    section: 'People',
    any: ['application.read'],
  },
  {
    href: '/admin/messages',
    label: 'Messages',
    icon: 'messages',
    section: 'People',
    any: ['message.read'],
  },
  {
    href: '/admin/whatsapp',
    label: 'WhatsApp',
    icon: 'whatsapp',
    section: 'People',
    any: ['whatsapp.reply'],
  },
  {
    href: '/admin/notifications',
    label: 'Notifications',
    icon: 'notifications',
    section: 'People',
    any: ['notification.read'],
  },
  {
    href: '/admin/students',
    label: 'Students',
    icon: 'students',
    section: 'People',
    any: ['student.read'],
  },
  {
    href: '/admin/pickup',
    label: 'Pickup check',
    icon: 'pickup',
    section: 'People',
    any: ['pickup.check'],
  },
  {
    href: '/admin/safeguarding',
    label: 'Safeguarding',
    icon: 'safeguarding',
    section: 'People',
    any: ['safeguarding.manage'],
  },
  {
    href: '/admin/records',
    label: 'Student records',
    icon: 'records',
    section: 'People',
    any: ['student.read'],
  },
  {
    href: '/admin/results',
    label: 'Results',
    icon: 'results',
    section: 'Teaching',
    any: ['result.read', 'result.enter', 'result.enter_any'],
  },
  {
    href: '/admin/attendance',
    label: 'Attendance',
    icon: 'attendance',
    section: 'Teaching',
    any: ['attendance.mark', 'attendance.manage'],
  },
  {
    href: '/admin/timetable',
    label: 'Timetables',
    icon: 'timetable',
    section: 'Teaching',
    any: ['timetable.manage', 'academic.read'],
  },
  {
    href: '/admin/homework',
    label: 'Homework',
    icon: 'homework',
    section: 'Teaching',
    any: ['homework.manage'],
  },
  {
    href: '/admin/lesson-notes',
    label: 'Lesson notes',
    icon: 'lessonNotes',
    section: 'Teaching',
    any: ['lesson_note.write', 'lesson_note.review'],
  },
  {
    href: '/admin/academics',
    label: 'Classes & subjects',
    icon: 'academics',
    section: 'Teaching',
    any: ['academic.read'],
  },
  {
    href: '/admin/announcements',
    label: 'Portal notices',
    icon: 'announcements',
    section: 'Teaching',
    any: ['announcement.read'],
  },
  {
    href: '/admin/content',
    label: 'Website pages',
    icon: 'pages',
    section: 'Website',
    any: ['content.manage'],
  },
  {
    href: '/admin/pictures',
    label: 'Site pictures',
    icon: 'gallery',
    section: 'Website',
    any: ['content.manage'],
  },
  {
    href: '/admin/content-settings',
    label: 'Content settings',
    icon: 'settings',
    section: 'Website',
    any: ['content.manage'],
  },
  {
    href: '/admin/site-theme',
    label: 'Site theme',
    icon: 'theme',
    section: 'Website',
    any: ['theme.manage'],
  },
  {
    href: '/admin/media',
    label: 'Media library',
    icon: 'media',
    section: 'Website',
    any: ['content.manage'],
  },
  {
    href: '/admin/newsletter',
    label: 'Newsletter',
    icon: 'newsletter',
    section: 'Website',
    any: ['newsletter.manage'],
  },
  {
    href: '/admin/alumni',
    label: 'Alumni',
    icon: 'alumni',
    section: 'Website',
    any: ['alumni.manage'],
  },
  { href: '/admin/news', label: 'News', icon: 'news', section: 'Website', any: ['news.read'] },
  {
    href: '/admin/events',
    label: 'Calendar',
    icon: 'events',
    section: 'Website',
    any: ['event.read'],
  },
  {
    href: '/admin/gallery',
    label: 'Gallery',
    icon: 'gallery',
    section: 'Website',
    any: ['gallery.manage'],
  },
  {
    href: '/admin/exam-results',
    label: 'Exam results',
    icon: 'examResults',
    section: 'Website',
    any: ['exam_result.manage'],
  },
  {
    href: '/admin/testimonials',
    label: 'Testimonials',
    icon: 'testimonials',
    section: 'Website',
    any: ['testimonial.manage'],
  },
  {
    href: '/admin/fees',
    label: 'Fee schedule',
    icon: 'fees',
    section: 'Money',
    any: ['fee.manage'],
  },
  {
    href: '/admin/billing',
    label: 'Billing',
    icon: 'billing',
    section: 'Money',
    any: ['invoice.read'],
  },
  {
    href: '/admin/result-pins',
    label: 'Result PINs',
    icon: 'resultPins',
    section: 'Money',
    any: ['result_pin.manage'],
  },
  {
    href: '/admin/payments',
    label: 'Online payments',
    icon: 'payments',
    section: 'Money',
    any: ['payment.configure'],
  },
  {
    href: '/admin/staff',
    label: 'Staff accounts',
    icon: 'staff',
    section: 'Administration',
    any: ['user.read'],
  },
  {
    href: '/admin/roles',
    label: 'Roles',
    icon: 'roles',
    section: 'Administration',
    any: ['role.read'],
  },
  {
    href: '/admin/audit',
    label: 'Audit log',
    icon: 'audit',
    section: 'Administration',
    any: ['audit.read'],
  },
  {
    href: '/admin/settings',
    label: 'School settings',
    icon: 'settings',
    section: 'Administration',
    any: ['setting.read'],
  },
  {
    href: '/admin/transport',
    label: 'School bus',
    icon: 'transport',
    section: 'Administration',
    any: ['transport.manage'],
  },
  {
    href: '/admin/clubs',
    label: 'Clubs',
    icon: 'clubs',
    section: 'Teaching',
    any: ['club.manage'],
  },
  {
    href: '/admin/careers',
    label: 'Careers',
    icon: 'careers',
    section: 'Administration',
    any: ['career.manage'],
  },
  {
    href: '/admin/backups',
    label: 'Backups',
    icon: 'backups',
    section: 'Administration',
    any: ['backup.manage'],
  },
  {
    href: '/admin/privacy',
    label: 'Privacy & retention',
    icon: 'privacy',
    section: 'Administration',
    any: ['privacy.manage'],
  },
  {
    href: '/admin/launch',
    label: 'Launch checklist',
    icon: 'launch',
    section: 'Administration',
    any: ['setting.read'],
  },
];

/**
 * Staff shell. The menu only lists areas the signed-in person may open; each
 * page and API route still checks its own permission on the server.
 */
/** The staff shell. `modal` is the pop-out slot (messages, applications, records). */
export default async function AdminLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const [user, school, store, siteTheme] = await Promise.all([
    requireStaffPage({ allowPasswordChange: true, allowMfaSetup: true }),
    getSchoolProfile(),
    cookies(),
    getSiteTheme(),
  ]);
  const theme = resolveTheme(store.get(THEME_COOKIE)?.value, siteTheme).choice;

  const [openApplications, newMessages, waitingChats] = await Promise.all([
    can(user, 'application.read')
      ? db.application.count({
          where: { deletedAt: null, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        })
      : Promise.resolve(0),
    can(user, 'message.read')
      ? db.contactMessage.count({ where: { deletedAt: null, status: 'NEW' } })
      : Promise.resolve(0),
    can(user, 'whatsapp.reply') ? countWaitingChats() : Promise.resolve(0),
  ]);

  const items: AdminNavItem[] = NAV.filter((item) => canAny(user, item.any)).map(
    ({ any: _any, ...item }) => ({
      ...item,
      badge:
        item.href === '/admin/admissions'
          ? openApplications
          : item.href === '/admin/messages'
            ? newMessages
            : item.href === '/admin/whatsapp'
              ? waitingChats
              : undefined,
    }),
  );

  return (
    <div className="mx-auto flex w-full max-w-(--frame-max) gap-4 p-3 sm:p-4">
      <AdminSidebar items={items} />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="glass-strong shadow-depth sticky top-3 z-30 flex items-center justify-between gap-2 rounded-xl py-2 pr-2 pl-3">
          <div className="flex min-w-0 items-center gap-2">
            <AdminMobileNav items={items} />
            <Link href="/admin" className="flex min-h-11 min-w-0 items-center gap-2.5">
              <Crest size={32} />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="text-fg truncate text-sm font-bold">{school.schoolName}</span>
                <span className="text-subtle truncate text-xs">Staff area</span>
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/"
              className="text-muted hover:text-fg hidden min-h-11 items-center gap-1.5 rounded-md px-3 text-sm md:inline-flex"
            >
              <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> Website
            </Link>
            {siteTheme.visitorsCanSwitch ? <ThemeToggle initial={theme} /> : null}
            <Link
              href="/admin/account"
              className="text-fg hover:bg-glass-strong inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm sm:px-3"
            >
              <UserRound aria-hidden size={20} strokeWidth={1.75} />
              {/* The visible name and role are part of the link's name (WCAG 2.5.3). */}
              <span className="sr-only">My account: </span>
              <span className="sr-only sm:hidden">{user.fullName}</span>
              <span className="hidden flex-col leading-tight sm:flex">
                <span className="font-semibold">{user.fullName}</span>
                <span className="text-subtle text-xs">
                  {user.roles.map((role) => role.name).join(', ') || 'No role'}
                </span>
              </span>
            </Link>
            <SignOutButton endpoint="/api/auth/staff/logout" compact />
          </div>
        </header>
        <ViewTransition default="page-enter">
          <main id="main" tabIndex={-1} className="min-w-0 pb-16 outline-none">
            {children}
          </main>
          {modal}
        </ViewTransition>
      </div>
    </div>
  );
}
