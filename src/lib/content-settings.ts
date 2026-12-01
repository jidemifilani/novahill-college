import { PUBLIC_NAV } from '@/content/site';

/**
 * Content settings (Website -> Content settings): what appears on the public
 * website and in what order, as opposed to what the words say (Website
 * pages). Plain data with no Zod, so the editor and the site share it; the
 * schema is validation/content-settings.ts.
 */

/** The home page's sections after the top photo, in their original order. */
export const HOME_SECTIONS = {
  why: { label: 'Why families choose us', hint: 'Figures, results, streams and the portal' },
  how: { label: 'How admission works', hint: 'The admission steps' },
  pictures: { label: 'Life in pictures', hint: 'Gallery albums, or the photos on the Home page' },
  term: { label: 'This term', hint: 'Latest news and the calendar' },
  values: { label: 'Motto and values', hint: 'The motto with the school’s values' },
  words: { label: 'Families’ words', hint: 'Testimonials. Never shown while there are none' },
  admissions: { label: 'Admissions', hint: 'The closing invitation and the status checker' },
} as const;

export type HomeSectionKey = keyof typeof HOME_SECTIONS;
export const HOME_SECTION_KEYS = Object.keys(HOME_SECTIONS) as HomeSectionKey[];

export const MENU_HREFS = PUBLIC_NAV.map((item) => item.href);
export type MenuHref = (typeof MENU_HREFS)[number];

export const ANNOUNCEMENT_TONES = ['highlight', 'brand', 'dark'] as const;

/** Where each network's links must point, so a typo or a trick is caught. */
export const SOCIAL_NETWORKS = {
  facebook: { label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
  instagram: { label: 'Instagram', hosts: ['instagram.com'] },
  x: { label: 'X (Twitter)', hosts: ['x.com', 'twitter.com'] },
  youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  linkedin: { label: 'LinkedIn', hosts: ['linkedin.com'] },
  tiktok: { label: 'TikTok', hosts: ['tiktok.com'] },
} as const;

export type SocialNetwork = keyof typeof SOCIAL_NETWORKS;
export const SOCIAL_KEYS = Object.keys(SOCIAL_NETWORKS) as SocialNetwork[];

/**
 * A demonstration site is hidden from search engines and says on every page
 * that it is one. It is the default, so a new site with sample content can
 * never be mistaken for a real school: staff open it when it is ready.
 */
export const VISIBILITIES = ['demo', 'public'] as const;

export type ContentSettings = {
  visibility: (typeof VISIBILITIES)[number];
  homeSections: { key: HomeSectionKey; visible: boolean }[];
  menu: { href: MenuHref; label: string; visible: boolean }[];
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkHref: string;
    tone: (typeof ANNOUNCEMENT_TONES)[number];
    /** Dates in Lagos, yyyy-mm-dd, or empty for no limit. Both days count. */
    startsOn: string;
    endsOn: string;
  };
  footer: { note: string } & Record<SocialNetwork, string>;
  sharing: {
    /** "media:<uuid>": the picture shown when a page is shared, or empty for the drawn card. */
    image: string;
    /** Shown by search engines and link previews; empty for the standard sentence. */
    description: string;
  };
};

export const DEFAULT_CONTENT_SETTINGS: ContentSettings = {
  visibility: 'demo',
  homeSections: HOME_SECTION_KEYS.map((key) => ({ key, visible: true })),
  menu: PUBLIC_NAV.map(({ href, label }) => ({ href, label, visible: true })),
  announcement: {
    enabled: false,
    text: '',
    linkLabel: '',
    linkHref: '',
    tone: 'highlight',
    startsOn: '',
    endsOn: '',
  },
  footer: { note: '', facebook: '', instagram: '', x: '', youtube: '', linkedin: '', tiktok: '' },
  sharing: { image: '', description: '' },
};

/** Today in Lagos, yyyy-mm-dd. */
export const lagosToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

/** Where the announcement stands today. yyyy-mm-dd compares correctly as text. */
export const announcementStatus = (
  { enabled, text, startsOn, endsOn }: ContentSettings['announcement'],
  today = lagosToday(),
): 'off' | 'waiting' | 'ended' | 'showing' => {
  if (!enabled || text.trim().length === 0) return 'off';
  if (endsOn && today > endsOn) return 'ended';
  if (startsOn && today < startsOn) return 'waiting';
  return 'showing';
};

export const announcementShows = (
  announcement: ContentSettings['announcement'],
  today = lagosToday(),
): boolean => announcementStatus(announcement, today) === 'showing';
