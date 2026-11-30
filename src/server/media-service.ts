import 'server-only';

import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { mediaRef } from '@/lib/content/image-ref';
import { CONTENT_PAGES, isContentPageKey } from '@/lib/content/pages';
import { db } from '@/lib/db';
import { assertCan, canAny } from '@/lib/rbac/guard';
import { mediaUpdateSchema } from '@/lib/validation/content';

import { encodeWebImage, publicImageFile } from './images';
import { checkUpload } from './storage-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The media library: pictures staff upload for slideshows and page photos in
 * the website editor. Each upload is re-encoded (images.ts), needs a
 * description for screen readers, and, if it shows students, a confirmation
 * that their parents agreed. A picture in use on a page cannot be deleted.
 */

const select = {
  id: true,
  fileId: true,
  altText: true,
  credit: true,
  width: true,
  height: true,
  createdAt: true,
} as const;

export type MediaItem = {
  id: string;
  fileId: string;
  altText: string;
  credit: string | null;
  width: number;
  height: number;
  createdAt: Date;
};

/**
 * The pictures to choose from: for the website editor, and for news editors
 * picking a story's cover. They are already public on the site; uploading and
 * deleting stay with content.manage.
 */
export const listMediaForPicker = async (actor: ServiceActor): Promise<MediaItem[]> => {
  if (!canAny(actor, ['content.manage', 'news.create', 'news.update'])) {
    throw new ForbiddenError();
  }
  return db.mediaAsset.findMany({ orderBy: { createdAt: 'desc' }, select, take: 500 });
};

export const listMedia = async (actor: ServiceActor): Promise<MediaItem[]> => {
  assertCan(actor, 'content.manage');
  return db.mediaAsset.findMany({ orderBy: { createdAt: 'desc' }, select, take: 500 });
};

/** Uploaded pictures that name a photographer or licence, for /credits. */
export const listCreditedMedia = async () =>
  db.mediaAsset.findMany({
    where: { credit: { not: null } },
    orderBy: { createdAt: 'asc' },
    select,
  });

/** For rendering pages: no permission needed, the pictures are public. */
export const findMediaByIds = async (ids: string[]): Promise<Map<string, MediaItem>> => {
  if (ids.length === 0) return new Map();
  const rows = await db.mediaAsset.findMany({ where: { id: { in: ids } }, select });
  return new Map(rows.map((row) => [row.id, row]));
};

export const uploadMedia = async (actor: ServiceActor, form: FormData) => {
  assertCan(actor, 'content.manage');
  if (form.get('consent') !== 'yes') {
    throw new ValidationError([
      {
        path: 'consent',
        message:
          'Confirm that the picture shows no students, or that their parents agreed to it being online.',
      },
    ]);
  }
  const altText = String(form.get('altText') ?? '').trim();
  if (altText.length < 5 || altText.length > 200) {
    throw new ValidationError([
      {
        path: 'altText',
        message: 'Describe the picture in 5 to 200 characters, for screen readers.',
      },
    ]);
  }
  const credit =
    String(form.get('credit') ?? '')
      .trim()
      .slice(0, 200) || null;
  const upload = await checkUpload(form.get('file'), {
    allowed: ['jpeg', 'png', 'webp'],
    maxBytes: 8 * 1024 * 1024,
  });
  const image = await encodeWebImage(upload.bytes);

  return db.$transaction(async (tx) => {
    const file = await tx.storedFile.create({
      data: publicImageFile(image, {
        ownerType: 'MediaAsset',
        ownerId: null,
        purpose: 'site_image',
        fileName: upload.fileName,
        uploadedById: actor.id,
      }),
      select: { id: true },
    });
    const asset = await tx.mediaAsset.create({
      data: {
        fileId: file.id,
        altText,
        credit,
        width: image.width,
        height: image.height,
        uploadedById: actor.id,
      },
      select,
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPLOADED',
        entityType: 'MediaAsset',
        entityId: asset.id,
        entityLabel: altText,
        after: { width: image.width, height: image.height, credit },
        ...auditContextFor(actor),
      },
      tx,
    );
    return asset;
  });
};

export const updateMedia = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'content.manage');
  const data = parseWith(mediaUpdateSchema, input);
  const before = await db.mediaAsset.findUnique({ where: { id }, select });
  if (!before) throw new NotFoundError('Picture');
  return db.$transaction(async (tx) => {
    const after = await tx.mediaAsset.update({
      where: { id },
      data: { altText: data.altText, credit: data.credit ?? null },
      select,
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'MediaAsset',
        entityId: id,
        entityLabel: after.altText,
        before: { altText: before.altText, credit: before.credit },
        after: { altText: after.altText, credit: after.credit },
        ...auditContextFor(actor),
      },
      tx,
    );
    return after;
  });
};

/** The editable pages and news stories that show this picture. */
export const mediaUsage = async (id: string): Promise<string[]> => {
  const ref = mediaRef(id);
  const [rows, stories] = await Promise.all([
    db.setting.findMany({
      where: { key: { startsWith: 'content.' } },
      select: { key: true, value: true },
    }),
    db.newsPost.findMany({
      where: { coverImage: ref, deletedAt: null },
      select: { title: true },
    }),
  ]);
  return [
    ...rows
      .filter((row) => JSON.stringify(row.value).includes(ref))
      .map((row) => row.key.slice('content.'.length))
      .map((key) => (isContentPageKey(key) ? CONTENT_PAGES[key].title : key)),
    ...stories.map((story) => `the news story "${story.title}"`),
  ];
};

export const deleteMedia = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'content.manage');
  const asset = await db.mediaAsset.findUnique({ where: { id }, select });
  if (!asset) throw new NotFoundError('Picture');
  const usedOn = await mediaUsage(id);
  if (usedOn.length > 0) {
    throw new ConflictError(
      `This picture is used on: ${usedOn.join(', ')}. Choose another picture there first.`,
    );
  }
  await db.$transaction(async (tx) => {
    await tx.mediaAsset.delete({ where: { id } });
    await tx.storedFile.delete({ where: { id: asset.fileId } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'MediaAsset',
        entityId: id,
        entityLabel: asset.altText,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
