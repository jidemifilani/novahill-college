/**
 * Site navigation and the search palette's destinations. Everything a school
 * edits (school profile, page text, slideshows and pictures) lives in the
 * database and is changed in the staff area.
 */

export const PUBLIC_NAV = [
  { href: '/about', label: 'About' },
  { href: '/academics', label: 'Academics' },
  { href: '/admissions', label: 'Admissions' },
  { href: '/student-life', label: 'Student life' },
  { href: '/news', label: 'News' },
  { href: '/events', label: 'Calendar' },
  { href: '/contact', label: 'Contact' },
] as const;

export type PaletteEntry = { href: string; label: string; hint: string; keywords: string };

/** Command palette destinations. Keywords help voice and typed search alike. */
export const PALETTE_ENTRIES: PaletteEntry[] = [
  {
    href: '/admissions/apply',
    label: 'Apply for admission',
    hint: 'Online application, about 10 minutes',
    keywords: 'apply enrol register form jss1 sss1 admission',
  },
  {
    href: '/admissions/status',
    label: 'Check application status',
    hint: 'Use your reference and email',
    keywords: 'status track reference progress offer',
  },
  {
    href: '/admissions#fees',
    label: 'School fees',
    hint: 'Tuition and levies per term',
    keywords: 'fees tuition cost price naira payment',
  },
  {
    href: '/admissions',
    label: 'How admission works',
    hint: 'Steps, requirements, key dates',
    keywords: 'requirements entrance exam assessment steps',
  },
  {
    href: '/events',
    label: 'School calendar',
    hint: 'Term dates and events',
    keywords: 'calendar term dates resumption holiday events sports',
  },
  {
    href: '/news',
    label: 'News',
    hint: 'Latest from the school',
    keywords: 'news stories updates results waec',
  },
  {
    href: '/academics',
    label: 'Academics',
    hint: 'JSS, SSS streams and subjects',
    keywords: 'subjects curriculum science commercial humanities waec neco bece',
  },
  {
    href: '/student-life',
    label: 'Student life',
    hint: 'Clubs, houses, facilities',
    keywords: 'clubs sports houses robotics music facilities boarding',
  },
  {
    href: '/gallery',
    label: 'Photo gallery',
    hint: 'Sports days, trips and celebrations',
    keywords: 'photos pictures gallery album sports day prize giving',
  },
  {
    href: '/academics/results',
    label: 'Exam results',
    hint: 'WAEC, NECO and BECE year by year',
    keywords: 'results waec neco bece wassce credits performance',
  },
  {
    href: '/about',
    label: 'About the school',
    hint: 'History, values, leadership',
    keywords: 'about history mission vision principal leadership',
  },
  {
    href: '/contact',
    label: 'Contact us',
    hint: 'Send a message or book a tour',
    keywords: 'contact phone email address tour visit map',
  },
  {
    href: '/portal/login',
    label: 'Student portal',
    hint: 'Results and notices',
    keywords: 'portal student results report card login',
  },
  {
    href: '/parent/login',
    label: 'Parent portal',
    hint: 'Your children: results, fees and notices',
    keywords: 'parent portal guardian child login fees results',
  },
  {
    href: '/app',
    label: 'Get the app',
    hint: 'Save the school on your phone',
    keywords: 'app install download phone home screen android iphone',
  },
  {
    href: '/staff/login',
    label: 'Staff sign in',
    hint: 'For teachers and administrators',
    keywords: 'staff teacher admin login dashboard',
  },
  {
    href: '/privacy',
    label: 'Privacy notice',
    hint: 'How we handle personal data',
    keywords: 'privacy ndpr gdpr data protection',
  },
];

// Page copy (values, milestones, leadership, subjects, streams, admission steps,
// FAQ, clubs, houses, facilities) is edited in the staff area under Website →
// Pages; its defaults live in src/lib/content/defaults.ts.
