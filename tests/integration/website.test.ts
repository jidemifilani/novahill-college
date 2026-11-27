import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import { ForbiddenError, ValidationError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import {
  createAlbum,
  deletePhoto,
  getPublishedAlbum,
  listPublishedAlbums,
  setAlbumCover,
  updateAlbum,
  updatePhoto,
  uploadPhoto,
} from '@/server/gallery-service';
import {
  listPublishedExamResults,
  listPublishedTestimonials,
  saveExamResult,
  saveTestimonial,
} from '@/server/showcase-service';
import { GET as serveFile } from '@/app/files/[id]/route';

import { createStaff, resetDatabase } from './helpers';

/** A real JPEG carrying camera and GPS metadata, as a phone would upload it. */
const phoneJpeg = async () =>
  sharp({ create: { width: 3200, height: 2400, channels: 3, background: { r: 40, g: 90, b: 160 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: 'TestPhone', Model: 'Camera 1' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '6/1 26/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '3/1 28/1 0/1' },
    })
    .toBuffer();

const uploadForm = async (consent: boolean, altText = 'Pupils racing in the 100 metres') => {
  const form = new FormData();
  form.set('file', new File([new Uint8Array(await phoneJpeg())], 'IMG_0001.JPG', { type: 'image/jpeg' }));
  form.set('altText', altText);
  if (consent) form.set('consent', 'yes');
  return form;
};

const fileRequest = (id: string) =>
  serveFile(new Request(`http://localhost/files/${id}`), { params: Promise.resolve({ id }) });

describe('photo gallery (recommendation 41)', () => {
  beforeEach(resetDatabase);

  it('refuses a photo without parental consent and strips location data from accepted ones', async () => {
    const { actor } = await createStaff('communications');
    const album = await createAlbum(actor, {
      title: 'Sports day',
      description: '',
      eventDate: '2026-03-14',
      isPublished: false,
    });

    await expect(uploadPhoto(actor, album.id, await uploadForm(false))).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(await db.photo.count()).toBe(0);

    const photo = await uploadPhoto(actor, album.id, await uploadForm(true));
    const file = await db.storedFile.findUniqueOrThrow({ where: { id: photo.fileId } });
    expect(file).toMatchObject({ contentType: 'image/webp', isPublic: true, width: 2400, height: 1800 });
    const metadata = await sharp(Buffer.from(file.data)).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.exif).toBeUndefined();

    // The first photo becomes the cover, and the upload is in the audit log.
    expect((await db.album.findUniqueOrThrow({ where: { id: album.id } })).coverPhotoId).toBe(photo.id);
    expect(await db.auditLog.count({ where: { entityId: album.id, action: 'UPLOADED' } })).toBe(1);
  });

  it('keeps hidden albums off the website and serves only public files', async () => {
    const { actor } = await createStaff('communications');
    const album = await createAlbum(actor, {
      title: 'Prize giving',
      description: '',
      eventDate: '',
      isPublished: false,
    });
    const photo = await uploadPhoto(actor, album.id, await uploadForm(true));

    expect(await listPublishedAlbums()).toHaveLength(0);
    expect(await getPublishedAlbum(album.slug)).toBeNull();

    await updateAlbum(actor, album.id, {
      title: 'Prize giving',
      description: '',
      eventDate: '',
      isPublished: true,
    });
    const [listed] = await listPublishedAlbums();
    expect(listed).toMatchObject({ slug: album.slug, photoCount: 1 });
    expect((await fileRequest(photo.fileId)).status).toBe(200);

    // A private upload (an applicant's birth certificate) is never served here.
    const privateFile = await db.storedFile.create({
      data: {
        ownerType: 'Application',
        purpose: 'birth_certificate',
        fileName: 'cert.pdf',
        contentType: 'application/pdf',
        sizeBytes: 4,
        sha256: 'x'.repeat(64),
        data: new Uint8Array([37, 80, 68, 70]),
        isPublic: false,
      },
    });
    expect((await fileRequest(privateFile.id)).status).toBe(404);
    expect((await fileRequest('not-a-uuid')).status).toBe(404);
  });

  it('audits photo edits and cover changes, and moves the cover on when it is deleted', async () => {
    const { actor } = await createStaff('communications');
    const album = await createAlbum(actor, { title: 'Excursion', description: '', eventDate: '', isPublished: true });
    const first = await uploadPhoto(actor, album.id, await uploadForm(true));
    const second = await uploadPhoto(actor, album.id, await uploadForm(true));

    await expect(updatePhoto(actor, first.id, { altText: 'abc', caption: '' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await updatePhoto(actor, first.id, { altText: 'Students at the national museum', caption: 'Lagos' });
    await setAlbumCover(actor, second.id);
    expect(await db.auditLog.count({ where: { entityType: 'Photo', action: 'UPDATE' } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityType: 'Album', action: 'UPDATE' } })).toBe(1);

    await deletePhoto(actor, second.id);
    const after = await db.album.findUniqueOrThrow({ where: { id: album.id } });
    expect(after.coverPhotoId).toBe(first.id);
    expect(await db.storedFile.count({ where: { id: second.fileId } })).toBe(0);
  });

  it('is closed to staff without the gallery permission', async () => {
    const { actor } = await createStaff('teacher');
    await expect(
      createAlbum(actor, { title: 'Not mine', description: '', eventDate: '', isPublished: true }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('testimonials and exam results (recommendations 48 and 49)', () => {
  beforeEach(resetDatabase);

  it('publishes a testimonial only with confirmed consent', async () => {
    const { actor } = await createStaff('communications');
    const base = {
      quote: 'The school kept us informed every single week of the term.',
      name: 'Mrs A.',
      role: 'Parent of a JSS 2 student',
      isPublished: true,
      sortOrder: 0,
    };
    await expect(saveTestimonial(actor, null, { ...base, consentConfirmed: false })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await saveTestimonial(actor, null, { ...base, consentConfirmed: true });
    expect(await listPublishedTestimonials()).toHaveLength(1);
    expect(await db.auditLog.count({ where: { entityType: 'Testimonial', action: 'CREATE' } })).toBe(1);
  });

  it('keeps one row per exam and year, and rejects impossible figures', async () => {
    const { actor } = await createStaff('exams_officer');
    const row = { year: 2025, exam: 'WAEC', candidates: 100, fiveCreditsWithCore: 90, distinctions: null, note: '', isPublished: true };
    await saveExamResult(actor, row);
    await saveExamResult(actor, { ...row, fiveCreditsWithCore: 92 });
    const published = await listPublishedExamResults();
    expect(published).toHaveLength(1);
    expect(published[0]?.fiveCreditsWithCore).toBe(92);

    await expect(saveExamResult(actor, { ...row, fiveCreditsWithCore: 101 })).rejects.toBeInstanceOf(
      ValidationError,
    );
    const { actor: comms } = await createStaff('communications');
    await expect(saveExamResult(comms, row)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
