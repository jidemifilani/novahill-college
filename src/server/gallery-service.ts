import 'server-only';

import { createHash } from 'node:crypto';

import sharp from 'sharp';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { slugify } from '@/lib/utils';
import { albumSchema, photoUpdateSchema } from '@/lib/validation/website';

import { checkUpload } from './storage-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The photo gallery (recommendation 41). Every upload is re-encoded: turned
 * the right way up, capped at 2400 px and saved as WebP with all metadata
 * removed, so no photo of a child can leak the GPS position of a home or the
 * school. The uploader must confirm parental consent for each photo.
 */

const MAX_EDGE = 2400;

// ── Public ──────────────────────────────────────────────────────────────────

export const listPublishedAlbums = async () => {
  const albums = await db.album.findMany({
    where: { isPublished: true, deletedAt: null, photos: { some: {} } },
    // Dated events newest first; undated albums (the campus, everyday lessons) after them.
    orderBy: [{ eventDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    include: { _count: { select: { photos: true } } },
  });
  const coverIds = albums.map((album) => album.coverPhotoId).filter(Boolean) as string[];
  const covers = new Map(
    (
      await db.photo.findMany({
        where: { id: { in: coverIds } },
        select: { id: true, fileId: true, altText: true, width: true, height: true },
      })
    ).map((photo) => [photo.id, photo]),
  );
  return albums.map((album) => ({
    ...album,
    photoCount: album._count.photos,
    cover: album.coverPhotoId ? (covers.get(album.coverPhotoId) ?? null) : null,
  }));
};

export const getPublishedAlbum = async (slug: string) =>
  db.album.findFirst({
    where: { slug, isPublished: true, deletedAt: null },
    include: { photos: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
  });

// ── Staff ───────────────────────────────────────────────────────────────────

export const listAlbums = async (actor: ServiceActor) => {
  assertCan(actor, 'gallery.manage');
  return db.album.findMany({
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'desc' }],
    include: { _count: { select: { photos: true } } },
  });
};

export const getAlbum = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'gallery.manage');
  const album = await db.album.findFirst({
    where: { id, deletedAt: null },
    include: { photos: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
  });
  if (!album) throw new NotFoundError('Album');
  return album;
};

const uniqueSlug = async (title: string, excludeId?: string) => {
  const base = slugify(title).slice(0, 160) || 'album';
  for (let suffix = 0; suffix < 50; suffix += 1) {
    const slug = suffix === 0 ? base : `${base}-${suffix + 1}`;
    const clash = await db.album.findFirst({
      where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return slug;
  }
  return `${base}-${Date.now()}`;
};

export const createAlbum = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'gallery.manage');
  const data = parseWith(albumSchema, input);
  const slug = await uniqueSlug(data.title);
  return db.$transaction(async (tx) => {
    const album = await tx.album.create({
      data: {
        slug,
        title: data.title,
        description: data.description ?? null,
        eventDate: data.eventDate ? new Date(`${data.eventDate}T00:00:00Z`) : null,
        isPublished: data.isPublished,
        createdById: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Album',
        entityId: album.id,
        entityLabel: album.title,
        ...auditContextFor(actor),
      },
      tx,
    );
    return album;
  });
};

export const updateAlbum = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'gallery.manage');
  const data = parseWith(albumSchema, input);
  const existing = await getAlbum(actor, id);
  return db.$transaction(async (tx) => {
    const album = await tx.album.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description ?? null,
        eventDate: data.eventDate ? new Date(`${data.eventDate}T00:00:00Z`) : null,
        isPublished: data.isPublished,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action:
          existing.isPublished !== album.isPublished
            ? album.isPublished
              ? 'PUBLISH'
              : 'UNPUBLISH'
            : 'UPDATE',
        entityType: 'Album',
        entityId: id,
        entityLabel: album.title,
        ...auditContextFor(actor),
      },
      tx,
    );
    return album;
  });
};

export const deleteAlbum = async (actor: ServiceActor, id: string) => {
  const album = await getAlbum(actor, id);
  await db.$transaction(async (tx) => {
    await tx.storedFile.deleteMany({
      where: { id: { in: album.photos.map((photo) => photo.fileId) } },
    });
    await tx.photo.deleteMany({ where: { albumId: id } });
    await tx.album.update({ where: { id }, data: { deletedAt: new Date(), isPublished: false } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Album',
        entityId: id,
        entityLabel: album.title,
        after: { photosRemoved: album.photos.length },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Resizes and strips the photo, stores it publicly and adds it to the album. */
export const uploadPhoto = async (actor: ServiceActor, albumId: string, form: FormData) => {
  assertCan(actor, 'gallery.manage');
  if (form.get('consent') !== 'yes') {
    throw new ValidationError([
      {
        path: 'consent',
        message:
          'Confirm that parents have agreed to every child in this photo being shown online.',
      },
    ]);
  }
  const altText = String(form.get('altText') ?? '').trim();
  const upload = await checkUpload(form.get('file'), {
    allowed: ['jpeg', 'png', 'webp'],
    maxBytes: 8 * 1024 * 1024,
  });
  const album = await getAlbum(actor, albumId);

  const { data, info } = await sharp(upload.bytes, { failOn: 'error' })
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const bytes = new Uint8Array(data);

  return db.$transaction(async (tx) => {
    const file = await tx.storedFile.create({
      data: {
        ownerType: 'Photo',
        ownerId: albumId,
        purpose: 'gallery_photo',
        fileName: upload.fileName.replace(/\.[a-z0-9]+$/i, '.webp'),
        contentType: 'image/webp',
        sizeBytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        data: bytes,
        isPublic: true,
        width: info.width,
        height: info.height,
        uploadedById: actor.id,
      },
      select: { id: true },
    });
    const photo = await tx.photo.create({
      data: {
        albumId,
        fileId: file.id,
        altText: altText.length >= 5 ? altText.slice(0, 200) : `Photo from ${album.title}`,
        sortOrder: album.photos.length,
        width: info.width,
        height: info.height,
        consentConfirmed: true,
        uploadedById: actor.id,
      },
    });
    if (!album.coverPhotoId) {
      await tx.album.update({ where: { id: albumId }, data: { coverPhotoId: photo.id } });
    }
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPLOADED',
        entityType: 'Album',
        entityId: albumId,
        entityLabel: album.title,
        after: {
          photoId: photo.id,
          width: info.width,
          height: info.height,
          consentConfirmed: true,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return photo;
  });
};

export const updatePhoto = async (actor: ServiceActor, photoId: string, input: unknown) => {
  assertCan(actor, 'gallery.manage');
  const data = parseWith(photoUpdateSchema, input);
  const photo = await db.photo.findUnique({ where: { id: photoId }, include: { album: true } });
  if (!photo) throw new NotFoundError('Photo');
  return db.$transaction(async (tx) => {
    const updated = await tx.photo.update({
      where: { id: photoId },
      data: {
        altText: data.altText,
        caption: data.caption ?? null,
        credit: data.credit ?? null,
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Photo',
        entityId: photoId,
        entityLabel: photo.album.title,
        before: {
          altText: photo.altText,
          caption: photo.caption,
          credit: photo.credit,
          sortOrder: photo.sortOrder,
        },
        after: {
          altText: updated.altText,
          caption: updated.caption,
          credit: updated.credit,
          sortOrder: updated.sortOrder,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const setAlbumCover = async (actor: ServiceActor, photoId: string) => {
  assertCan(actor, 'gallery.manage');
  const photo = await db.photo.findUnique({ where: { id: photoId }, include: { album: true } });
  if (!photo) throw new NotFoundError('Photo');
  await db.$transaction(async (tx) => {
    await tx.album.update({ where: { id: photo.albumId }, data: { coverPhotoId: photo.id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Album',
        entityId: photo.albumId,
        entityLabel: photo.album.title,
        before: { coverPhotoId: photo.album.coverPhotoId },
        after: { coverPhotoId: photo.id },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

export const deletePhoto = async (actor: ServiceActor, photoId: string) => {
  assertCan(actor, 'gallery.manage');
  const photo = await db.photo.findUnique({ where: { id: photoId }, include: { album: true } });
  if (!photo) throw new NotFoundError('Photo');
  await db.$transaction(async (tx) => {
    await tx.photo.delete({ where: { id: photoId } });
    await tx.storedFile.delete({ where: { id: photo.fileId } });
    if (photo.album.coverPhotoId === photoId) {
      const next = await tx.photo.findFirst({
        where: { albumId: photo.albumId },
        orderBy: { sortOrder: 'asc' },
      });
      await tx.album.update({
        where: { id: photo.albumId },
        data: { coverPhotoId: next?.id ?? null },
      });
    }
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Photo',
        entityId: photoId,
        entityLabel: photo.album.title,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
