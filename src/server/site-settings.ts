import 'server-only';

import { cache } from 'react';
import type { z } from 'zod';

import { ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import {
  DEFAULT_CONTENT_SETTINGS,
  HOME_SECTION_KEYS,
  type ContentSettings,
} from '@/lib/content-settings';
import { parseImageRef } from '@/lib/content/image-ref';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import type { PermissionKey } from '@/lib/rbac/permissions';
import { DEFAULT_SITE_THEME, type SiteTheme } from '@/lib/site-theme/theme';
import { PUBLIC_NAV } from '@/content/site';
import { contentSettingsSchema } from '@/lib/validation/content-settings';
import { siteThemeSchema } from '@/lib/validation/site-theme';

import { findMediaByIds } from './media-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The site theme and the content settings: one validated JSON document each.
 * Every public page reads both, in a single query cached per request. A
 * stored value that is missing or no longer valid falls back to its default
 * one part at a time, so a bad save or a newer version of the site can never
 * take a page down or silently undo everything else.
 */

const THEME_KEY = 'site.theme';
const CONTENT_KEY = 'site.content';

const readBoth = cache(async () => {
  const rows = await db.setting.findMany({
    where: { key: { in: [THEME_KEY, CONTENT_KEY] } },
    select: { key: true, value: true, updatedAt: true },
  });
  return new Map(rows.map((row) => [row.key, row]));
});

const coerce = <T extends object>(
  shape: Record<string, z.ZodType>,
  defaults: T,
  stored: unknown,
): T => {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => {
      const parsed = shape[key]?.safeParse(saved[key]);
      return [key, parsed?.success ? parsed.data : fallback];
    }),
  ) as T;
};

const coerceTheme = (stored: unknown) => coerce(siteThemeSchema.shape, DEFAULT_SITE_THEME, stored);

/**
 * Home sections and menu pages added after the last save appear at the end,
 * and ones that no longer exist disappear, instead of the list being reset.
 */
const complete = (stored: unknown): unknown => {
  if (!stored || typeof stored !== 'object') return stored;
  const value = { ...stored } as Partial<ContentSettings>;
  if (Array.isArray(value.homeSections)) {
    const known = value.homeSections.filter((item) => HOME_SECTION_KEYS.includes(item?.key));
    const have = new Set(known.map((item) => item.key));
    value.homeSections = [
      ...known,
      ...HOME_SECTION_KEYS.filter((key) => !have.has(key)).map((key) => ({ key, visible: true })),
    ];
  }
  if (Array.isArray(value.menu)) {
    const known = value.menu.filter((item) => PUBLIC_NAV.some((page) => page.href === item?.href));
    const have = new Set(known.map((item) => item.href));
    value.menu = [
      ...known,
      ...PUBLIC_NAV.filter((page) => !have.has(page.href)).map(({ href, label }) => ({
        href,
        label,
        visible: true,
      })),
    ];
  }
  return value;
};

const coerceContent = (stored: unknown) =>
  coerce(contentSettingsSchema.shape, DEFAULT_CONTENT_SETTINGS, complete(stored));

export const getSiteTheme = cache(async (): Promise<SiteTheme> =>
  coerceTheme((await readBoth()).get(THEME_KEY)?.value),
);

export const getContentSettings = cache(async (): Promise<ContentSettings> =>
  coerceContent((await readBoth()).get(CONTENT_KEY)?.value),
);

export type SiteLogo = { fileId: string; src: string; width: number; height: number };

/** The uploaded logo, or null for the drawn crest (none chosen, or since deleted). */
export const getSiteLogo = cache(async (): Promise<SiteLogo | null> => {
  const ref = parseImageRef((await getSiteTheme()).logo);
  if (ref?.kind !== 'media') return null;
  const item = (await findMediaByIds([ref.id])).get(ref.id);
  return item
    ? { fileId: item.fileId, src: `/files/${item.fileId}`, width: item.width, height: item.height }
    : null;
});

const checkPicture = async (ref: string, path: string) => {
  const parsed = parseImageRef(ref);
  if (!ref) return;
  if (parsed?.kind !== 'media' || !(await findMediaByIds([parsed.id])).has(parsed.id)) {
    throw new ValidationError([
      { path, message: 'That picture is no longer in the media library. Choose another.' },
    ]);
  }
};

const save = async <T extends object>(
  actor: ServiceActor,
  permission: PermissionKey,
  key: string,
  label: string,
  next: T,
  coerceStored: (stored: unknown) => T,
): Promise<T> => {
  assertCan(actor, permission);
  return db.$transaction(async (tx) => {
    const existing = await tx.setting.findUnique({ where: { key }, select: { value: true } });
    const before = coerceStored(existing?.value);
    await tx.setting.upsert({
      where: { key },
      create: { key, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });
    const diff = diffSnapshots(
      before as Record<string, unknown>,
      next as unknown as Record<string, unknown>,
    );
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SETTING_UPDATED',
        entityType: 'Setting',
        entityId: key,
        entityLabel: label,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return next;
  });
};

export const updateSiteTheme = async (actor: ServiceActor, input: unknown): Promise<SiteTheme> => {
  assertCan(actor, 'theme.manage');
  const next = parseWith(siteThemeSchema, input);
  await checkPicture(next.logo, 'logo');
  return save(actor, 'theme.manage', THEME_KEY, 'Site theme', next, coerceTheme);
};

export const updateContentSettings = async (
  actor: ServiceActor,
  input: unknown,
): Promise<ContentSettings> => {
  assertCan(actor, 'content.manage');
  const next = parseWith(contentSettingsSchema, input);
  await checkPicture(next.sharing.image, 'sharing.image');
  return save(actor, 'content.manage', CONTENT_KEY, 'Content settings', next, coerceContent);
};
