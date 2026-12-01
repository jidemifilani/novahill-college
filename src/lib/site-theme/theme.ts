import { contrast, css, hex, solve, type Oklch } from './color';

/**
 * Site themes: what an administrator may choose under Website -> Site theme.
 * No Zod here, so the editor and the public site share it at no cost; the
 * schema in validation/site-theme.ts is built from these lists.
 */

export const THEME_PRESETS = {
  'campus-bright': {
    label: 'Campus Bright',
    description: 'School green with sun yellow. The original look.',
    brandHue: 150,
    brandChroma: 0.14,
    accentHue: 95,
    accentLight: 0.87,
    accentChroma: 0.17,
  },
  'royal-navy': {
    label: 'Royal Navy',
    description: 'Deep blue with gold: formal and established.',
    brandHue: 262,
    brandChroma: 0.15,
    accentHue: 85,
    accentLight: 0.85,
    accentChroma: 0.15,
  },
  burgundy: {
    label: 'Burgundy',
    description: 'Wine red with warm gold: a heritage school.',
    brandHue: 14,
    brandChroma: 0.15,
    accentHue: 82,
    accentLight: 0.86,
    accentChroma: 0.14,
  },
  'ocean-teal': {
    label: 'Ocean Teal',
    description: 'Calm teal with coral.',
    brandHue: 200,
    brandChroma: 0.11,
    accentHue: 45,
    accentLight: 0.82,
    accentChroma: 0.13,
  },
  'royal-purple': {
    label: 'Royal Purple',
    description: 'Rich purple with bright yellow.',
    brandHue: 300,
    brandChroma: 0.17,
    accentHue: 95,
    accentLight: 0.88,
    accentChroma: 0.17,
  },
  terracotta: {
    label: 'Terracotta',
    description: 'Warm earth red with sky blue.',
    brandHue: 40,
    brandChroma: 0.13,
    accentHue: 220,
    accentLight: 0.85,
    accentChroma: 0.09,
  },
  graphite: {
    label: 'Graphite',
    description: 'Quiet slate grey with one bright yellow.',
    brandHue: 255,
    brandChroma: 0.035,
    accentHue: 95,
    accentLight: 0.88,
    accentChroma: 0.17,
  },
} as const;

export type ThemePresetKey = keyof typeof THEME_PRESETS;
export const THEME_PRESET_KEYS = Object.keys(THEME_PRESETS) as ThemePresetKey[];
export const THEME_CHOICES = [...THEME_PRESET_KEYS, 'custom'] as const;

export const THEME_STRENGTHS = ['soft', 'standard', 'vivid'] as const;
export const THEME_CORNERS = ['round', 'gentle', 'square'] as const;
export const THEME_FONTS = ['modern', 'clean', 'classic'] as const;
export const THEME_MODES = ['device', 'light', 'dark'] as const;
export const THEME_MOTIONS = ['full', 'calm'] as const;

export type SiteTheme = {
  preset: (typeof THEME_CHOICES)[number];
  /** Custom only: positions on the colour wheel, 0 to 359. */
  brandHue: number;
  accentHue: number;
  strength: (typeof THEME_STRENGTHS)[number];
  corners: (typeof THEME_CORNERS)[number];
  font: (typeof THEME_FONTS)[number];
  mode: (typeof THEME_MODES)[number];
  visitorsCanSwitch: boolean;
  motion: (typeof THEME_MOTIONS)[number];
  /** "media:<uuid>" of the school's logo, or empty for the drawn crest. */
  logo: string;
};

export const DEFAULT_SITE_THEME: SiteTheme = {
  preset: 'campus-bright',
  brandHue: 150,
  accentHue: 95,
  strength: 'standard',
  corners: 'round',
  font: 'modern',
  mode: 'device',
  visitorsCanSwitch: true,
  motion: 'full',
  logo: '',
};

const STRENGTH_CHROMA = { soft: 0.08, standard: 0.14, vivid: 0.19 } as const;

type Recipe = {
  brandHue: number;
  brandChroma: number;
  accentHue: number;
  accentLight: number;
  accentChroma: number;
};

export const recipeFor = (theme: SiteTheme): Recipe =>
  theme.preset === 'custom'
    ? {
        brandHue: theme.brandHue,
        brandChroma: STRENGTH_CHROMA[theme.strength],
        accentHue: theme.accentHue,
        accentLight: 0.86,
        accentChroma: 0.15,
      }
    : THEME_PRESETS[theme.preset];

// ── Tokens ──────────────────────────────────────────────────────────────────

/** AA for normal text is 4.5; the margin absorbs rounding. */
const AA = 4.6;
const WHITE: Oklch = { l: 1, c: 0, h: 0 };

export type Tokens = Record<string, Oklch>;

const all = (backgrounds: Oklch[], minimum: number) => (color: Oklch) =>
  backgrounds.every((background) => contrast(color, background) >= minimum);

/** The colour tokens of one theme in one mode (names as in globals.css). */
export const buildTokens = (recipe: Recipe, mode: 'light' | 'dark'): Tokens => {
  const h = recipe.brandHue;
  // Neutrals carry a little of the brand colour, less when the brand is grey.
  const tint = Math.min(1, recipe.brandChroma / 0.14);
  const n = (l: number, c: number, a?: number): Oklch => ({
    l,
    c: c * tint,
    h,
    ...(a === undefined ? {} : { a }),
  });
  const brand = (l: number, c = recipe.brandChroma): Oklch => ({ l, c, h });
  const highlight = (l: number, c = recipe.accentChroma): Oklch => ({
    l,
    c,
    h: recipe.accentHue,
  });

  const ink = n(0.235, 0.045);
  const onSun = ink;
  const sun = solve(highlight(recipe.accentLight), 1, (color) => contrast(onSun, color) >= 7);

  if (mode === 'light') {
    const canvas = n(0.995, 0.004);
    const raised = n(0.972, 0.025);
    const strong = n(0.948, 0.028);
    const surfaces = [canvas, raised, WHITE, strong];
    const accent = solve(
      brand(0.53),
      -1,
      (color) => contrast(WHITE, color) >= AA && all([canvas, raised], 3)(color),
    );
    const soft = { ...accent, a: 0.12 };
    const sunSoft = { ...sun, a: 0.3 };
    const accentText = solve(
      { ...accent, l: Math.min(0.47, accent.l) },
      -1,
      (color) => all(surfaces, AA)(color) && contrast(color, soft, strong) >= AA,
    );
    const gold = solve(
      highlight(0.5, 0.11),
      -1,
      (color) => all(surfaces, AA)(color) && contrast(color, sunSoft, WHITE) >= AA,
    );
    return {
      canvas,
      'canvas-raised': raised,
      surface: WHITE,
      'surface-strong': strong,
      fg: ink,
      muted: n(0.43, 0.035),
      subtle: n(0.5, 0.035),
      line: { ...ink, a: 0.12 },
      'line-strong': { ...ink, a: 0.24 },
      accent,
      'accent-strong': { ...accent, l: accent.l - 0.06 },
      'on-accent': { l: 0.995, c: 0, h: 0 },
      'accent-soft': soft,
      'accent-text': accentText,
      chart: accent,
      sun,
      'on-sun': onSun,
      'sun-soft': sunSoft,
      gold,
      'gold-soft': sunSoft,
      'on-gold': { l: 0.995, c: 0, h: 0 },
      forest: n(0.33, 0.075),
      ink: n(0.2, 0.04),
      paper: n(0.995, 0.003),
      glass: WHITE,
      'glass-strong': WHITE,
    };
  }

  const canvas = n(0.175, 0.022);
  const raised = n(0.205, 0.028);
  const surface = n(0.225, 0.03);
  const strong = n(0.27, 0.035);
  const surfaces = [canvas, raised, surface, strong];
  const onAccent = n(0.2, 0.04);
  const accent = solve(
    brand(0.76, recipe.brandChroma * 1.2),
    1,
    (color) => contrast(onAccent, color) >= AA && all([canvas, raised], 3)(color),
  );
  const soft = { ...accent, a: 0.16 };
  const sunSoft = { ...sun, a: 0.16 };
  const accentText = solve(
    brand(0.82),
    1,
    (color) => all(surfaces, AA)(color) && contrast(color, soft, strong) >= AA,
  );
  return {
    canvas,
    'canvas-raised': raised,
    surface,
    'surface-strong': strong,
    fg: n(0.97, 0.01),
    muted: n(0.82, 0.025),
    subtle: n(0.76, 0.03),
    line: { l: 1, c: 0, h: 0, a: 0.1 },
    'line-strong': { l: 1, c: 0, h: 0, a: 0.2 },
    accent,
    'accent-strong': { ...accent, l: Math.min(0.95, accent.l + 0.06) },
    'on-accent': onAccent,
    'accent-soft': soft,
    'accent-text': accentText,
    chart: { ...accent, l: accent.l - 0.08 },
    sun,
    'on-sun': onSun,
    'sun-soft': sunSoft,
    gold: solve(highlight(0.87), 1, all(surfaces, AA)),
    'gold-soft': sunSoft,
    'on-gold': onAccent,
    forest: n(0.3, 0.07),
    ink: n(0.14, 0.02),
    paper: n(0.995, 0.003),
    glass: surface,
    'glass-strong': surface,
  };
};

/** Text tokens for a region on a photo, a deep band or the footer (.scheme-dark). */
export const buildDarkScheme = (recipe: Recipe): Tokens => {
  const dark = buildTokens(recipe, 'dark');
  const light = buildTokens(recipe, 'light');
  const tint = Math.min(1, recipe.brandChroma / 0.14);
  const n = (l: number, c: number): Oklch => ({ l, c: c * tint, h: recipe.brandHue });
  const surface = n(0.26, 0.04);
  const strong = n(0.31, 0.045);
  const backs = [light.forest, light.ink, dark.forest, dark.ink, surface, strong] as Oklch[];
  const accent = dark.accent as Oklch;
  return {
    fg: n(0.98, 0.008),
    muted: n(0.9, 0.02),
    subtle: n(0.86, 0.025),
    line: { l: 1, c: 0, h: 0, a: 0.16 },
    'line-strong': { l: 1, c: 0, h: 0, a: 0.32 },
    surface,
    'surface-strong': strong,
    accent,
    'accent-strong': dark['accent-strong'] as Oklch,
    'on-accent': dark['on-accent'] as Oklch,
    'accent-soft': { ...accent, a: 0.18 },
    'accent-text': solve({ l: 0.85, c: recipe.brandChroma, h: recipe.brandHue }, 1, all(backs, AA)),
    gold: solve({ l: 0.87, c: recipe.accentChroma, h: recipe.accentHue }, 1, all(backs, AA)),
  };
};

/** Text tokens for a region on a block of the highlight colour (.scheme-sun). */
export const buildSunScheme = (recipe: Recipe): Tokens => {
  const { sun, fg, paper, forest } = buildTokens(recipe, 'light') as {
    sun: Oklch;
    fg: Oklch;
    paper: Oklch;
    forest: Oklch;
  };
  const muted = solve({ ...fg, l: 0.3 }, -1, all([sun, paper], AA));
  return {
    fg,
    muted,
    subtle: muted,
    line: { ...fg, a: 0.2 },
    'line-strong': { ...fg, a: 0.36 },
    surface: paper,
    'accent-text': solve(forest, -1, all([sun, paper], AA)),
  };
};

// ── CSS ─────────────────────────────────────────────────────────────────────

export const tokenEntries = (tokens: Tokens): [string, string][] =>
  Object.entries(tokens).map(([name, color]) => [`--color-${name}`, css(color)]);

const declarations = (entries: [string, string][]) =>
  entries.map(([name, value]) => `${name}:${value}`).join(';');

const CORNERS: Record<SiteTheme['corners'], [string, string][]> = {
  round: [],
  gentle: [
    ['--radius-sm', '0.375rem'],
    ['--radius-md', '0.625rem'],
    ['--radius-lg', '0.875rem'],
    ['--radius-xl', '1.125rem'],
    ['--radius-2xl', '1.5rem'],
    ['--radius-control', '0.75rem'],
  ],
  square: [
    ['--radius-sm', '0.125rem'],
    ['--radius-md', '0.1875rem'],
    ['--radius-lg', '0.25rem'],
    ['--radius-xl', '0.25rem'],
    ['--radius-2xl', '0.375rem'],
    ['--radius-control', '0.25rem'],
  ],
};

const FALLBACK = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
const FONTS: Record<SiteTheme['font'], [string, string][]> = {
  modern: [],
  clean: [['--font-display', `var(--font-inter), ${FALLBACK}`]],
  classic: [['--font-display', `var(--font-serif), var(--font-inter), Georgia, serif`]],
};

export const shapeEntries = (theme: SiteTheme): [string, string][] => [
  ...CORNERS[theme.corners],
  ...FONTS[theme.font],
];

const shadows = (mode: 'light' | 'dark', hue: number): [string, string][] =>
  mode === 'light'
    ? [
        [
          '--shadow-depth',
          `0 1px 2px oklch(0.3 0.04 ${hue} / 0.06), 0 20px 44px -28px oklch(0.3 0.05 ${hue} / 0.32)`,
        ],
      ]
    : [];

/**
 * The style sheet a theme adds to every page, or an empty string for the
 * original theme (globals.css already is it). `:root:root` outranks the
 * selectors there without depending on which sheet loads first. Every value
 * comes from the lists above or is a number, so nothing a person typed can
 * reach the sheet.
 */
export const themeCss = (theme: SiteTheme): string => {
  const recipe = recipeFor(theme);
  const shape = shapeEntries(theme);
  const parts: string[] = [];
  if (shape.length > 0) parts.push(`:root:root{${declarations(shape)}}`);
  if (theme.preset === 'campus-bright') return parts.join('');

  const light = declarations([
    ...tokenEntries(buildTokens(recipe, 'light')),
    ...shadows('light', recipe.brandHue),
  ]);
  const dark = declarations(tokenEntries(buildTokens(recipe, 'dark')));
  parts.push(
    `:root:root{--accent-h:${recipe.brandHue};${light}}`,
    `@media (prefers-color-scheme:dark){:root:root:not([data-theme='light']){${dark}}}`,
    `:root:root[data-theme='dark']{${dark}}`,
    `:root .scheme-dark{${declarations(tokenEntries(buildDarkScheme(recipe)))}}`,
    `:root .scheme-sun{${declarations(tokenEntries(buildSunScheme(recipe)))}}`,
    // High contrast still wins over any theme (globals.css, prefers-contrast).
    '@media (prefers-contrast:more){:root:root:root{--color-muted:var(--color-fg);--color-subtle:var(--color-fg);--color-line:var(--color-fg);--color-line-strong:var(--color-fg)}}',
  );
  return parts.join('');
};

/** Email programs read no style sheet of ours either. Emails are always light. */
export const themeMailColours = (theme: SiteTheme) => {
  const light = buildTokens(recipeFor(theme), 'light');
  const of = (name: string) => hex(light[name] as Oklch);
  return {
    page: of('canvas-raised'),
    card: of('surface'),
    text: of('fg'),
    muted: of('muted'),
    line: of('surface-strong'),
    button: of('accent'),
    buttonText: of('on-accent'),
    link: of('accent-text'),
  };
};

export type MailColours = ReturnType<typeof themeMailColours>;

/** Fixed colours for images that cannot read CSS: icons, link cards, the browser bar. */
export const themeHex = (theme: SiteTheme) => {
  const recipe = recipeFor(theme);
  const light = buildTokens(recipe, 'light');
  const dark = buildTokens(recipe, 'dark');
  const scheme = buildDarkScheme(recipe);
  const of = (tokens: Tokens, name: string) => hex(tokens[name] as Oklch);
  return {
    lightCanvas: of(light, 'canvas'),
    darkCanvas: of(dark, 'canvas'),
    forest: of(light, 'forest'),
    brand: of(light, 'accent'),
    brandOnDark: of(scheme, 'accent-text'),
    highlight: of(light, 'sun'),
    textOnDark: of(scheme, 'fg'),
    mutedOnDark: of(scheme, 'muted'),
  };
};
