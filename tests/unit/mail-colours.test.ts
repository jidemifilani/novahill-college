import { describe, expect, it } from 'vitest';

import { genericEmail, newsletterEmail, paintMail, staffWelcomeEmail } from '@/lib/mailer';
import { contrast, type Oklch } from '@/lib/site-theme/color';
import {
  buildTokens,
  DEFAULT_SITE_THEME,
  recipeFor,
  THEME_PRESET_KEYS,
  themeMailColours,
} from '@/lib/site-theme/theme';

const colours = themeMailColours(DEFAULT_SITE_THEME);

describe('emails follow the site theme', () => {
  const emails = [
    genericEmail('Novahill College', 'A heading', ['A line'], {
      url: 'https://novahill.example/x',
      label: 'Open',
    }),
    staffWelcomeEmail('Novahill College', 'Ada', 'https://novahill.example/staff', 'a-password'),
    newsletterEmail('Novahill College', {
      subject: 'This term',
      intro: 'Hello',
      posts: [
        {
          title: 'Fair',
          excerpt: 'It went well',
          url: 'https://novahill.example/n',
          date: 'Today',
        },
      ],
      unsubscribeUrl: 'https://novahill.example/u',
    }),
  ];

  it('carries no colour of its own, and every named colour is filled in', () => {
    for (const { html = '' } of emails) {
      expect(html.match(/(?:color|background|border)[^;"]*#[0-9a-f]{3,8}/gi)).toBeNull();
      const painted = paintMail(html, colours);
      expect(painted).not.toContain('[[mail:');
      expect(painted).toContain(colours.card);
    }
  });

  it('leaves anything that only looks like a colour name alone', () => {
    expect(paintMail('[[mail:constructor]] [[mail:nope]]', colours)).toBe(
      '[[mail:constructor]] [[mail:nope]]',
    );
  });

  it('is readable in every theme', () => {
    for (const preset of THEME_PRESET_KEYS) {
      const light = buildTokens(recipeFor({ ...DEFAULT_SITE_THEME, preset }), 'light');
      for (const [text, back] of [
        ['fg', 'canvas-raised'],
        ['fg', 'surface'],
        ['muted', 'surface'],
        ['accent-text', 'surface'],
        ['on-accent', 'accent'],
      ] as const) {
        expect(
          contrast(light[text] as Oklch, light[back] as Oklch),
          `${preset}: ${text} on ${back}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
