import { z } from 'zod';

import {
  THEME_CHOICES,
  THEME_CORNERS,
  THEME_FONTS,
  THEME_MODES,
  THEME_MOTIONS,
  THEME_STRENGTHS,
} from '@/lib/site-theme/theme';

/**
 * The site theme, shared by the editor and the server. Everything is a choice
 * from a fixed list or a whole number, so no text a person typed can end up
 * in the style sheet the theme becomes.
 */

const hue = z
  .number('Choose a colour on the slider.')
  .int('Choose a colour on the slider.')
  .min(0, 'Choose a colour on the slider.')
  .max(359, 'Choose a colour on the slider.');

export const siteThemeSchema = z.object({
  preset: z.enum(THEME_CHOICES, 'Choose a theme.'),
  brandHue: hue,
  accentHue: hue,
  strength: z.enum(THEME_STRENGTHS),
  corners: z.enum(THEME_CORNERS),
  font: z.enum(THEME_FONTS),
  mode: z.enum(THEME_MODES),
  visitorsCanSwitch: z.boolean(),
  motion: z.enum(THEME_MOTIONS),
  /** A logo is always an uploaded picture; the built-in photos are not logos. */
  logo: z
    .string()
    .trim()
    .regex(/^(?:media:[0-9a-f-]{36})?$/, 'Choose the logo again, or remove it.'),
});
