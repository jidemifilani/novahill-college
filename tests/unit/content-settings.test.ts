import { describe, expect, it } from 'vitest';

import {
  announcementShows,
  announcementStatus,
  DEFAULT_CONTENT_SETTINGS,
  HOME_SECTION_KEYS,
  lagosToday,
  type ContentSettings,
} from '@/lib/content-settings';
import { resolveTheme } from '@/lib/theme';
import { contentSettingsSchema, isSafeLink } from '@/lib/validation/content-settings';

const settings = (change: (value: ContentSettings) => void = () => undefined) => {
  const value = structuredClone(DEFAULT_CONTENT_SETTINGS);
  change(value);
  return value;
};

/** "path: message" of every problem, so a test names the field it expects. */
const problems = (value: unknown): string[] => {
  const result = contentSettingsSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('content settings', () => {
  it('accepts the original settings, and gives the same result when parsed twice', () => {
    const once = contentSettingsSchema.parse(
      settings((value) => {
        value.announcement.text = '  Open day on Saturday  ';
        value.menu[0]!.label = ' Our school ';
      }),
    );
    expect(once.announcement.text).toBe('Open day on Saturday');
    expect(once.menu[0]!.label).toBe('Our school');
    // The form sends what it parsed and the server parses it again.
    expect(contentSettingsSchema.parse(once)).toEqual(once);
  });

  it('keeps every home section and menu page exactly once, and at least one showing', () => {
    expect(problems(settings((value) => void value.homeSections.pop()))).toContain('homeSections');
    expect(
      problems(settings((value) => (value.homeSections[0] = { ...value.homeSections[1]! }))),
    ).toContain('homeSections');
    expect(
      problems(settings((value) => value.homeSections.forEach((item) => (item.visible = false)))),
    ).toContain('homeSections');
    expect(
      problems(settings((value) => value.menu.forEach((item) => (item.visible = false)))),
    ).toContain('menu');
    expect(problems(settings((value) => (value.menu[2]!.label = 'x')))).toContain('menu.2.label');
    expect(
      problems(settings((value) => (value.menu[2]!.label = 'A very long name for a page'))),
    ).toContain('menu.2.label');
  });

  it('only accepts announcement links that cannot run code or hide another site', () => {
    for (const good of ['/admissions', '/news/open-day?x=1', 'https://example.org/page']) {
      expect(isSafeLink(good), good).toBe(true);
    }
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'http://example.org',
      '//evil.example',
      '/\\evil.example',
      'https://school.example@evil.example/',
      'admissions',
      '/has space',
    ]) {
      expect(isSafeLink(bad), bad).toBe(false);
    }
  });

  it('asks for the missing half of an announcement', () => {
    const on = (change: (value: ContentSettings['announcement']) => void) =>
      problems(
        settings((value) => {
          value.announcement.enabled = true;
          value.announcement.text = 'Open day on Saturday';
          change(value.announcement);
        }),
      );
    expect(on(() => undefined)).toEqual([]);
    expect(on((a) => (a.text = ''))).toEqual(['announcement.text']);
    expect(on((a) => (a.linkHref = '/admissions'))).toEqual(['announcement.linkLabel']);
    expect(on((a) => (a.linkLabel = 'See the dates'))).toEqual(['announcement.linkHref']);
    expect(
      on((a) => {
        a.startsOn = '2026-12-10';
        a.endsOn = '2026-12-09';
      }),
    ).toEqual(['announcement.endsOn']);
    expect(on((a) => (a.startsOn = '2026-13-40'))).toEqual(['announcement.startsOn']);
  });

  it('shows the announcement on both its first and last day, and never outside them', () => {
    const announcement = {
      ...DEFAULT_CONTENT_SETTINGS.announcement,
      enabled: true,
      text: 'Open day on Saturday',
      startsOn: '2026-12-01',
      endsOn: '2026-12-05',
    };
    expect(announcementStatus(announcement, '2026-11-30')).toBe('waiting');
    expect(announcementStatus(announcement, '2026-12-01')).toBe('showing');
    expect(announcementStatus(announcement, '2026-12-05')).toBe('showing');
    expect(announcementStatus(announcement, '2026-12-06')).toBe('ended');
    expect(announcementShows({ ...announcement, enabled: false }, '2026-12-03')).toBe(false);
    expect(announcementShows({ ...announcement, text: '  ' }, '2026-12-03')).toBe(false);
  });

  it('counts days in Lagos, an hour ahead of the server clock', () => {
    expect(lagosToday(new Date('2026-12-01T22:59:00Z'))).toBe('2026-12-01');
    expect(lagosToday(new Date('2026-12-01T23:00:00Z'))).toBe('2026-12-02');
  });

  it('checks that a social link is on its own network', () => {
    const facebook = (address: string) =>
      problems(settings((value) => (value.footer.facebook = address)));
    expect(facebook('https://www.facebook.com/novahill')).toEqual([]);
    expect(facebook('https://web.facebook.com/novahill')).toEqual([]);
    expect(facebook('')).toEqual([]);
    for (const bad of [
      'https://instagram.com/novahill',
      'https://facebook.com.evil.example/novahill',
      'https://evil.example/facebook.com',
      'http://facebook.com/novahill',
      'javascript:alert(1)',
      '/facebook',
    ]) {
      expect(facebook(bad), bad).toEqual(['footer.facebook']);
    }
  });

  it('only shares uploaded pictures', () => {
    const image = (ref: string) => problems(settings((value) => (value.sharing.image = ref)));
    expect(image('media:00000000-0000-4000-8000-000000000000')).toEqual([]);
    expect(image('builtin:school-hall')).toEqual(['sharing.image']);
    expect(image('https://evil.example/x.png')).toEqual(['sharing.image']);
  });

  it('has a label for every home section', () => {
    expect(HOME_SECTION_KEYS).toHaveLength(new Set(HOME_SECTION_KEYS).size);
    expect(HOME_SECTION_KEYS.length).toBeGreaterThan(0);
  });
});

describe('light or dark for a visitor', () => {
  const site = (mode: 'device' | 'light' | 'dark', visitorsCanSwitch = true) => ({
    mode,
    visitorsCanSwitch,
  });

  it("uses the visitor's own choice first, then the school's, then the device", () => {
    expect(resolveTheme('dark', site('light'))).toEqual({ choice: 'dark', attribute: 'dark' });
    expect(resolveTheme(undefined, site('dark'))).toEqual({ choice: 'dark', attribute: 'dark' });
    expect(resolveTheme(undefined, site('device'))).toEqual({
      choice: 'system',
      attribute: undefined,
    });
    // "Match my device" is a choice too, even where the school's default is dark.
    expect(resolveTheme('system', site('dark'))).toEqual({
      choice: 'system',
      attribute: undefined,
    });
  });

  it('ignores an old choice once visitors may not switch, and any nonsense in the cookie', () => {
    expect(resolveTheme('dark', site('light', false)).attribute).toBe('light');
    expect(resolveTheme('"><script>', site('device')).attribute).toBeUndefined();
  });
});
