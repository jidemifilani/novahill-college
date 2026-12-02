/**
 * The school as an app on a phone's home screen. Three of them, so the icon a
 * parent saves opens the parent portal and not the front page. Same site,
 * same sign-in: an installed app is a bookmark with its own window.
 */

export const APP_AREAS = {
  parents: {
    suffix: 'Parents',
    start: '/parent',
    page: '/app',
    description: 'Report cards, fees, attendance, homework and notices for your children.',
    shortcuts: [
      { name: 'My children', url: '/parent' },
      { name: 'My account', url: '/parent/account' },
      { name: 'School calendar', url: '/events' },
    ],
  },
  students: {
    suffix: 'Students',
    start: '/portal',
    page: '/app/students',
    description: 'Results, timetable, homework, clubs and notices.',
    shortcuts: [
      { name: 'Timetable', url: '/portal/timetable' },
      { name: 'Homework', url: '/portal/homework' },
      { name: 'School calendar', url: '/events' },
    ],
  },
  staff: {
    suffix: 'Staff',
    start: '/admin',
    page: '/app/staff',
    description: 'Scores, registers, lesson notes and messages.',
    shortcuts: [
      { name: 'Enter scores', url: '/admin/results' },
      { name: 'Take the register', url: '/admin/attendance' },
      { name: 'Homework', url: '/admin/homework' },
    ],
  },
} as const;

export type AppArea = keyof typeof APP_AREAS;

export const isAppArea = (value: string): value is AppArea => Object.hasOwn(APP_AREAS, value);

export const appName = (shortName: string, area: AppArea): string =>
  `${shortName} ${APP_AREAS[area].suffix}`;

export const manifestPath = (area: AppArea): string => `/app-manifest/${area}`;
