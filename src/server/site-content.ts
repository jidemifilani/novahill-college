import 'server-only';

import type { StaticImageData } from 'next/image';
import { cache } from 'react';

import { ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { photo, creditLine } from '@/content/photos';
import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import type { TokenValues } from '@/lib/content/fields';
import { collectImageRefs, parseImageRef } from '@/lib/content/image-ref';
import { CONTENT_PAGES, type ContentOf, type ContentPageKey } from '@/lib/content/pages';
import { pictureSlots } from '@/lib/content/picture-slots';
import { pageSchema, sectionSchemaFor } from '@/lib/content/schema';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { pagePictureSchema } from '@/lib/validation/media-edit';

import { findMediaByIds } from './media-service';
import type { SchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Website content edited in the staff area (Website → Pages). Each page is
 * one settings row, "content.<page>". Reading never fails: a section that is
 * missing or no longer valid falls back to its default, so a bad save or a
 * newer site version can never blank a page.
 */

const settingKey = (page: ContentPageKey) => `content.${page}`;

const merge = <K extends ContentPageKey>(page: K, stored: unknown): ContentOf<K> => {
  const defaults = DEFAULT_CONTENT[page] as Record<string, unknown>;
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const section of Object.keys(CONTENT_PAGES[page].sections)) {
    const schema = sectionSchemaFor(page, section);
    // A section saved before a field was added lacks that field: fill it from
    // the defaults, so adding a field never hides what a school has written.
    const stored = saved[section];
    const complete =
      stored && typeof stored === 'object'
        ? { ...(defaults[section] as object), ...stored }
        : undefined;
    const parsed = schema?.safeParse(complete);
    result[section] = parsed?.success ? parsed.data : defaults[section];
  }
  return result as ContentOf<K>;
};

/** The content a public page shows (saved edits over the defaults). */
export const getPageContent = cache(
  async <K extends ContentPageKey>(page: K): Promise<ContentOf<K>> => {
    const row = await db.setting.findUnique({
      where: { key: settingKey(page) },
      select: { value: true },
    });
    return merge(page, row?.value);
  },
);

export const getPageContentForEdit = async <K extends ContentPageKey>(
  actor: ServiceActor,
  page: K,
) => {
  assertCan(actor, 'content.manage');
  const row = await db.setting.findUnique({
    where: { key: settingKey(page) },
    select: { value: true, updatedAt: true },
  });
  return { content: merge(page, row?.value), savedAt: row?.updatedAt ?? null };
};

export const savePageContent = async (
  actor: ServiceActor,
  page: ContentPageKey,
  input: unknown,
) => {
  assertCan(actor, 'content.manage');
  const data = parseWith(pageSchema(page), input) as Record<string, unknown>;

  // Media pictures must exist (built-in photos are checked by the schema).
  const mediaIds = [...collectImageRefs(data)]
    .map(parseImageRef)
    .flatMap((ref) => (ref?.kind === 'media' ? [ref.id] : []));
  const found = await findMediaByIds(mediaIds);
  const missing = mediaIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new ValidationError([
      { path: '', message: 'A chosen picture is no longer in the media library. Choose it again.' },
    ]);
  }

  const before = merge(
    page,
    (await db.setting.findUnique({ where: { key: settingKey(page) }, select: { value: true } }))
      ?.value,
  ) as Record<string, unknown>;
  const changed = Object.keys(data).filter(
    (section) => JSON.stringify(data[section]) !== JSON.stringify(before[section]),
  );

  await db.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: settingKey(page) },
      create: { key: settingKey(page), value: data as object, updatedById: actor.id },
      update: { value: data as object, updatedById: actor.id },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'PageContent',
        entityId: null,
        entityLabel: `${CONTENT_PAGES[page].title}: ${changed.length ? changed.join(', ') : 'no changes'}`,
        before: Object.fromEntries(changed.map((section) => [section, before[section]])),
        after: Object.fromEntries(changed.map((section) => [section, data[section]])),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  return { changed };
};

/**
 * Swaps one picture on a page, from the Site pictures board. The path must
 * name a picture slot that exists on the page right now; the whole page then
 * goes through the same validation, checks and audit as the editor.
 */
export const setPagePicture = async (actor: ServiceActor, page: ContentPageKey, input: unknown) => {
  assertCan(actor, 'content.manage');
  const { path, ref } = parseWith(pagePictureSchema, input);
  const { content } = await getPageContentForEdit(actor, page);
  const next = structuredClone(content) as Record<string, unknown>;
  const slot = pictureSlots(CONTENT_PAGES[page], next).find((item) => item.path === path);
  if (!slot) {
    throw new ValidationError([
      { path: 'path', message: 'That picture is no longer on the page. Refresh and try again.' },
    ]);
  }
  const keys = path.split('.');
  const last = keys.pop() as string;
  const holder = keys.reduce((value, key) => value[key] as Record<string, unknown>, next);
  holder[last] = ref;
  await savePageContent(actor, page, next);
  return { previous: slot.ref };
};

// ── Pictures ────────────────────────────────────────────────────────────────

export type ResolvedImage = {
  src: StaticImageData | string;
  width: number;
  height: number;
  alt: string;
  credit: string | null;
  /** CSS object-position: what to keep in view when a page crops the picture. */
  focus?: string;
};

/** Turns every image reference on a page into something <ServerImage> can draw. */
export const resolveImages = async (content: unknown): Promise<Map<string, ResolvedImage>> => {
  const refs = [...collectImageRefs(content)];
  const mediaIds = refs
    .map(parseImageRef)
    .flatMap((ref) => (ref?.kind === 'media' ? [ref.id] : []));
  const media = await findMediaByIds(mediaIds);
  const resolved = new Map<string, ResolvedImage>();
  for (const ref of refs) {
    const parsed = parseImageRef(ref);
    if (parsed?.kind === 'builtin') {
      const builtin = photo(parsed.key);
      resolved.set(ref, {
        src: builtin.image,
        width: builtin.image.width,
        height: builtin.image.height,
        alt: builtin.alt,
        credit: creditLine(parsed.key),
      });
    } else if (parsed?.kind === 'media') {
      const item = media.get(parsed.id);
      if (item) {
        resolved.set(ref, {
          src: `/files/${item.fileId}`,
          width: item.width,
          height: item.height,
          alt: item.altText,
          credit: item.credit,
          ...(item.focusX !== 50 || item.focusY !== 50
            ? { focus: `${item.focusX}% ${item.focusY}%` }
            : {}),
        });
      }
    }
  }
  return resolved;
};

/** Values for the {placeholders} in page text. */
export const contentTokens = (school: SchoolProfile): TokenValues => ({
  school: school.schoolName,
  short: school.shortName,
  motto: school.motto,
  founded: String(school.foundedYear),
  years: String(new Date().getFullYear() - school.foundedYear),
  students: String(school.studentCount),
  session: school.admissionsSession,
  waec: String(school.waecCreditRate),
});
