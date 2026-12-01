import { z } from 'zod';

import {
  ANNOUNCEMENT_TONES,
  HOME_SECTION_KEYS,
  MENU_HREFS,
  SOCIAL_KEYS,
  SOCIAL_NETWORKS,
  VISIBILITIES,
  type ContentSettings,
  type SocialNetwork,
} from '@/lib/content-settings';

/** Content settings, shared by the editor and the server. */

const distinct = <T>(values: T[]) => new Set(values).size === values.length;

/** A page on this site ("/news") or a secure web address. Never a script or another site in disguise. */
export const isSafeLink = (value: string): boolean => {
  if (/^\/(?![/\\])[^\s\\]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
};

const isOnNetwork = (value: string, network: SocialNetwork): boolean => {
  if (!isSafeLink(value) || value.startsWith('/')) return false;
  const host = new URL(value).hostname.replace(/^(www|m|web|ng)\./, '');
  return (SOCIAL_NETWORKS[network].hosts as readonly string[]).includes(host);
};

const social = (network: SocialNetwork) =>
  z
    .string()
    .trim()
    .max(200, 'Keep it to 200 characters or fewer.')
    .refine(
      (value) => value === '' || isOnNetwork(value, network),
      `Paste the full ${SOCIAL_NETWORKS[network].label} address, starting with https://, or leave it empty.`,
    );

const day = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === '' ||
      (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))),
    'Choose a date, or leave it empty.',
  );

const announcement = z
  .object({
    enabled: z.boolean(),
    text: z.string().trim().max(160, 'Keep it to 160 characters or fewer.'),
    linkLabel: z.string().trim().max(40, 'Keep it to 40 characters or fewer.'),
    linkHref: z
      .string()
      .trim()
      .max(300, 'Keep it to 300 characters or fewer.')
      .refine(
        (value) => value === '' || isSafeLink(value),
        'Enter a page on this site, like /admissions, or an address starting with https://.',
      ),
    tone: z.enum(ANNOUNCEMENT_TONES),
    startsOn: day,
    endsOn: day,
  })
  .superRefine((value, ctx) => {
    if (value.enabled && value.text.length < 5) {
      ctx.addIssue({ code: 'custom', path: ['text'], message: 'Enter the announcement.' });
    }
    if (value.linkHref && !value.linkLabel) {
      ctx.addIssue({
        code: 'custom',
        path: ['linkLabel'],
        message: 'Say where the link goes, e.g. "See the dates".',
      });
    }
    if (value.linkLabel && !value.linkHref) {
      ctx.addIssue({
        code: 'custom',
        path: ['linkHref'],
        message: 'Add the address for the link.',
      });
    }
    if (value.startsOn && value.endsOn && value.endsOn < value.startsOn) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsOn'],
        message: 'The last day is before the first day.',
      });
    }
  });

export const contentSettingsSchema = z.object({
  visibility: z.enum(VISIBILITIES),
  homeSections: z
    .array(z.object({ key: z.enum(HOME_SECTION_KEYS), visible: z.boolean() }))
    .length(HOME_SECTION_KEYS.length)
    .refine((items) => distinct(items.map((item) => item.key)), 'Each section appears once.')
    .refine((items) => items.some((item) => item.visible), 'Show at least one section.'),
  menu: z
    .array(
      z.object({
        href: z.enum(MENU_HREFS),
        label: z
          .string()
          .trim()
          .min(2, 'Enter a name of at least 2 characters.')
          .max(18, 'Keep it to 18 characters so the menu fits.'),
        visible: z.boolean(),
      }),
    )
    .length(MENU_HREFS.length)
    .refine((items) => distinct(items.map((item) => item.href)), 'Each page appears once.')
    .refine((items) => items.some((item) => item.visible), 'Show at least one page in the menu.'),
  announcement,
  footer: z.object({
    note: z.string().trim().max(240, 'Keep it to 240 characters or fewer.'),
    ...(Object.fromEntries(SOCIAL_KEYS.map((key) => [key, social(key)])) as Record<
      SocialNetwork,
      ReturnType<typeof social>
    >),
  }),
  sharing: z.object({
    image: z
      .string()
      .trim()
      .regex(/^(?:media:[0-9a-f-]{36})?$/, 'Choose the picture again, or remove it.'),
    description: z.string().trim().max(200, 'Keep it to 200 characters or fewer.'),
  }),
}) satisfies z.ZodType<ContentSettings>;
