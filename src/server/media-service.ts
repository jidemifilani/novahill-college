import 'server-only';

import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { mediaRef } from '@/lib/content/image-ref';
import { CONTENT_PAGES, isContentPageKey } from '@/lib/content/pages';
import { db } from '@/lib/db';
import { assertCan, canAny } from '@/lib/rbac/guard';
import { isUnedited, MIN_PICTURE_EDGE, type PictureEdits } from '@/lib/picture-edit';
import { mediaUpdateSchema } from '@/lib/validation/content';
import { pictureEditSchema } from '@/lib/validation/media-edit';
import { Prisma } from '@/generated/prisma/client';

import { editWebImage, encodeWebImage, publicImageFile } from './images';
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
  originalFileId: true,
  edits: true,
  focusX: true,
  focusY: true,
  createdAt: true,
} as const;

export type MediaItem = {
  id: string;
  fileId: string;
  altText: string;
  credit: string | null;
  width: number;
  height: number;
  /** The upload before any edit; null when the picture has not been edited. */
  originalFileId: string | null;
  edits: unknown;
  focusX: number;
  focusY: number;
  createdAt: Date;
};

/**
 * The pictures to choose from: for the website editor, for news editors
 * picking a story's cover, and for the site theme's logo. They are already public on the site; uploading and
 * deleting stay with content.manage.
 */
export const listMediaForPicker = async (actor: ServiceActor): Promise<MediaItem[]> => {
  if (!canAny(actor, ['content.manage', 'theme.manage', 'news.create', 'news.update'])) {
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

/**
 * Crops, turns and adjusts a picture. The work always starts from the original
 * upload, so edits never pile up, quality is not lost twice, and "back to the
 * original" is always possible. Every page that shows the picture follows,
 * because pages refer to the picture and not to its file; the file gets a new
 * id, so no cache can show the old version.
 */
export const editMedia = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'content.manage');
  const { edits, focusX, focusY } = parseWith(pictureEditSchema, input);
  const asset = await db.mediaAsset.findUnique({ where: { id }, select });
  if (!asset) throw new NotFoundError('Picture');

  const sourceId = asset.originalFileId ?? asset.fileId;
  const source = await db.storedFile.findUnique({ where: { id: sourceId } });
  if (!source) throw new NotFoundError('Picture');

  const unedited = isUnedited(edits);
  const image = unedited ? null : await editWebImage(new Uint8Array(source.data), edits);
  if (image && Math.min(image.width, image.height) < MIN_PICTURE_EDGE) {
    throw new ValidationError([
      {
        path: 'edits.crop',
        message: `That leaves only ${image.width} by ${image.height} pixels, which would look blurred. Keep more of the picture.`,
      },
    ]);
  }

  return db.$transaction(async (tx) => {
    const file = image
      ? await tx.storedFile.create({
          data: publicImageFile(image, {
            ownerType: 'MediaAsset',
            ownerId: id,
            purpose: 'site_image',
            fileName: source.fileName,
            uploadedById: actor.id,
          }),
          select: { id: true },
        })
      : { id: sourceId };
    const after = await tx.mediaAsset.update({
      where: { id },
      data: {
        fileId: file.id,
        originalFileId: unedited ? null : sourceId,
        edits: unedited ? Prisma.DbNull : edits,
        width: image?.width ?? source.width ?? asset.width,
        height: image?.height ?? source.height ?? asset.height,
        focusX,
        focusY,
      },
      select,
    });
    // The previous edited version is replaced; the original is never deleted.
    if (asset.fileId !== sourceId) await tx.storedFile.delete({ where: { id: asset.fileId } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'MediaAsset',
        entityId: id,
        entityLabel: unedited
          ? `${asset.altText}: original picture`
          : `${asset.altText}: picture edited`,
        before: {
          edits: asset.edits as PictureEdits | null,
          focusX: asset.focusX,
          focusY: asset.focusY,
        },
        after: { edits: unedited ? null : edits, focusX, focusY },
        ...auditContextFor(actor),
      },
      tx,
    );
    return after;
  });
};

/** Where a picture is used outside the page content: the logo and the share image. */
const SETTING_USES: Record<string, string> = {
  'site.theme': 'Site theme (logo)',
  'site.content': 'Content settings (link preview)',
};

/** The editable pages, settings and news stories that show this picture. */
export const mediaUsage = async (id: string): Promise<string[]> => {
  const ref = mediaRef(id);
  const [rows, stories] = await Promise.all([
    db.setting.findMany({
      where: {
        OR: [{ key: { startsWith: 'content.' } }, { key: { in: Object.keys(SETTING_USES) } }],
      },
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
      .map((row) => {
        const key = row.key.slice('content.'.length);
        return SETTING_USES[row.key] ?? (isContentPageKey(key) ? CONTENT_PAGES[key].title : key);
      }),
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
    await tx.storedFile.deleteMany({
      where: {
        id: { in: [asset.fileId, ...(asset.originalFileId ? [asset.originalFileId] : [])] },
      },
    });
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
