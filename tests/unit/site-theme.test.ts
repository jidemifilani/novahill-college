import { describe, expect, it } from 'vitest';

import { contrast, fit, hex, type Oklch } from '@/lib/site-theme/color';
import {
  buildDarkScheme,
  buildSunScheme,
  buildTokens,
  DEFAULT_SITE_THEME,
  recipeFor,
  THEME_PRESET_KEYS,
  THEME_STRENGTHS,
  themeCss,
  type SiteTheme,
  type Tokens,
} from '@/lib/site-theme/theme';
import { siteThemeSchema } from '@/lib/validation/site-theme';

const at = (tokens: Tokens, name: string) => tokens[name] as Oklch;

/** Every text and background pairing the site uses, with WCAG AA as the floor. */
const failures = (theme: SiteTheme): string[] => {
  const recipe = recipeFor(theme);
  const problems: string[] = [];
  const check = (where: string, ratio: number, minimum = 4.5) => {
    if (ratio < minimum) problems.push(`${where}: ${ratio.toFixed(2)} < ${minimum}`);
  };
  for (const mode of ['light', 'dark'] as const) {
    const t = buildTokens(recipe, mode);
    for (const back of ['canvas', 'canvas-raised', 'surface', 'surface-strong']) {
      for (const text of ['fg', 'muted', 'subtle', 'accent-text', 'gold']) {
        check(`${mode} ${text} on ${back}`, contrast(at(t, text), at(t, back)));
      }
    }
    check(`${mode} button label`, contrast(at(t, 'on-accent'), at(t, 'accent')));
    check(`${mode} button label, hover`, contrast(at(t, 'on-accent'), at(t, 'accent-strong')));
    check(`${mode} highlight button`, contrast(at(t, 'on-sun'), at(t, 'sun')));
    check(`${mode} badge`, contrast(at(t, 'accent-text'), at(t, 'accent-soft'), at(t, 'surface')));
    check(`${mode} accent as a shape`, contrast(at(t, 'accent'), at(t, 'canvas')), 3);
    check(`${mode} pill on a photo`, contrast(at(t, 'ink'), at(t, 'paper')));
  }
  const scheme = buildDarkScheme(recipe);
  for (const mode of ['light', 'dark'] as const) {
    const t = buildTokens(recipe, mode);
    for (const text of ['fg', 'muted', 'subtle', 'accent-text', 'gold']) {
      check(`${text} on forest (${mode})`, contrast(at(scheme, text), at(t, 'forest')));
      check(`${text} on ink (${mode})`, contrast(at(scheme, text), at(t, 'ink')));
    }
  }
  for (const text of ['fg', 'muted', 'subtle', 'accent-text']) {
    check(`${text} on dark card`, contrast(at(scheme, text), at(scheme, 'surface')));
  }
  const onSun = buildSunScheme(recipe);
  const { sun } = buildTokens(recipe, 'light');
  for (const text of ['fg', 'muted', 'accent-text']) {
    check(`${text} on the highlight block`, contrast(at(onSun, text), sun as Oklch));
    check(`${text} on its card`, contrast(at(onSun, text), at(onSun, 'surface')));
  }
  return problems;
};

describe('theme colours', () => {
  it('measures contrast like WCAG', () => {
    const black = { l: 0, c: 0, h: 0 };
    const white = { l: 1, c: 0, h: 0 };
    expect(contrast(black, white)).toBeCloseTo(21, 1);
    expect(hex(white)).toBe('#ffffff');
    expect(hex({ l: 0.628, c: 0.2577, h: 29.23 })).toBe('#ff0000');
    // A colour no screen can show is pulled back into range.
    expect(fit({ l: 0.6, c: 0.4, h: 150 }).c).toBeLessThan(0.3);
  });

  it.each(THEME_PRESET_KEYS)('%s keeps AA contrast everywhere, light and dark', (preset) => {
    expect(failures({ ...DEFAULT_SITE_THEME, preset })).toEqual([]);
  });

  it('keeps AA contrast for every custom colour an administrator can pick', () => {
    const problems: string[] = [];
    for (let brandHue = 0; brandHue < 360; brandHue += 15) {
      for (const strength of THEME_STRENGTHS) {
        for (const accentHue of [0, 45, 95, 140, 200, 260, 320]) {
          const found = failures({
            ...DEFAULT_SITE_THEME,
            preset: 'custom',
            brandHue,
            accentHue,
            strength,
          });
          problems.push(...found.map((p) => `${brandHue}/${strength}/${accentHue} ${p}`));
        }
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  });
});

describe('theme style sheet', () => {
  it('adds nothing for the original theme', () => {
    expect(themeCss(DEFAULT_SITE_THEME)).toBe('');
  });

  it('covers light, dark, both region schemes and high contrast', () => {
    const sheet = themeCss({ ...DEFAULT_SITE_THEME, preset: 'royal-navy' });
    for (const part of [
      ':root:root{',
      'prefers-color-scheme:dark',
      "[data-theme='dark']",
      '.scheme-dark{',
      '.scheme-sun{',
      'prefers-contrast:more',
    ]) {
      expect(sheet).toContain(part);
    }
    expect(sheet).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('cannot carry anything a person typed into the page', () => {
    for (const bad of [
      { preset: '</style><script>alert(1)</script>' },
      { brandHue: '1;}</style>' },
      { brandHue: 999 },
      { brandHue: Number.NaN },
      { font: 'url(https://evil.example)' },
      { logo: 'https://evil.example/x.svg' },
      { logo: 'builtin:campus-field' },
    ]) {
      expect(siteThemeSchema.safeParse({ ...DEFAULT_SITE_THEME, ...bad }).success).toBe(false);
    }
    for (const preset of THEME_PRESET_KEYS) {
      expect(
        themeCss({ ...DEFAULT_SITE_THEME, preset, corners: 'square', font: 'classic' }),
      ).not.toMatch(/[<>\\]|url\(|@import/);
    }
  });

  it('has a schema that accepts its own output (the form sends parsed values)', () => {
    const once = siteThemeSchema.parse(DEFAULT_SITE_THEME);
    expect(siteThemeSchema.parse(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});
