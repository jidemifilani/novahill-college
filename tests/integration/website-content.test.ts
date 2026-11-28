import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import { ConflictError, ForbiddenError, ValidationError } from '@/lib/api/errors';
import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { db } from '@/lib/db';
import { deleteMedia, uploadMedia } from '@/server/media-service';
import { getPageContent, resolveImages, savePageContent } from '@/server/site-content';

import { createStaff, resetDatabase } from './helpers';

const pictureForm = async (consent = true, altText = 'Students in the chemistry laboratory') => {
  const jpeg = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 20, g: 120, b: 90 } },
  })
    .jpeg()
    .toBuffer();
  const form = new FormData();
  form.set('file', new File([new Uint8Array(jpeg)], 'lab.jpg', { type: 'image/jpeg' }));
  form.set('altText', altText);
  form.set('credit', 'Photo: Novahill College');
  if (consent) form.set('consent', 'yes');
  return form;
};

describe('website pages edited from the staff area', () => {
  beforeEach(resetDatabase);

  it('shows the original text until someone saves an edit, then the edit', async () => {
    expect((await getPageContent('home')).hero.title).toBe(DEFAULT_CONTENT.home.hero.title);

    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await pictureForm());
    const edited = structuredClone(DEFAULT_CONTENT.home);
    edited.hero.title = 'A new headline for the open day';
    edited.hero.slides = [
      { image: `media:${picture.id}`, caption: 'Our new laboratory' },
      ...edited.hero.slides.slice(0, 2),
    ];
    const result = await savePageContent(actor, 'home', edited);
    expect(result.changed).toEqual(['hero']);

    const content = await getPageContent('home');
    expect(content.hero.title).toBe('A new headline for the open day');
    expect(content.hero.slides).toHaveLength(3);
    const images = await resolveImages(content);
    expect(images.get(`media:${picture.id}`)).toMatchObject({
      src: `/files/${picture.fileId}`,
      alt: 'Students in the chemistry laboratory',
      credit: 'Photo: Novahill College',
    });

    const audit = await db.auditLog.findFirstOrThrow({ where: { entityType: 'PageContent' } });
    expect(audit.entityLabel).toBe('Home page: hero');
  });

  it('falls back to the original for a broken section without losing the others', async () => {
    const edited = structuredClone(DEFAULT_CONTENT.about);
    edited.milestones.title = 'Our journey';
    await db.setting.create({
      data: { key: 'content.about', value: { ...edited, hero: { title: '' } } },
    });
    const content = await getPageContent('about');
    expect(content.milestones.title).toBe('Our journey');
    expect(content.hero.title).toBe(DEFAULT_CONTENT.about.hero.title);
  });

  it('rejects invalid content, missing pictures and staff without the permission', async () => {
    const { actor } = await createStaff('communications');
    const broken = structuredClone(DEFAULT_CONTENT.studentLife);
    broken.hero.slides = [];
    await expect(savePageContent(actor, 'studentLife', broken)).rejects.toBeInstanceOf(
      ValidationError,
    );

    const ghost = structuredClone(DEFAULT_CONTENT.contact);
    ghost.sidebar.photo = 'media:00000000-0000-4000-8000-000000000000';
    await expect(savePageContent(actor, 'contact', ghost)).rejects.toBeInstanceOf(ValidationError);

    const { actor: teacher } = await createStaff('teacher');
    await expect(
      savePageContent(teacher, 'contact', DEFAULT_CONTENT.contact),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('media library', () => {
  beforeEach(resetDatabase);

  it('needs a description and the consent check, and strips the picture to WebP', async () => {
    const { actor } = await createStaff('communications');
    await expect(uploadMedia(actor, await pictureForm(false))).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(uploadMedia(actor, await pictureForm(true, 'lab'))).rejects.toBeInstanceOf(
      ValidationError,
    );
    const item = await uploadMedia(actor, await pictureForm());
    const file = await db.storedFile.findUniqueOrThrow({ where: { id: item.fileId } });
    expect(file).toMatchObject({ contentType: 'image/webp', isPublic: true });
  });

  it('will not delete a picture a page still uses', async () => {
    const { actor } = await createStaff('communications');
    const item = await uploadMedia(actor, await pictureForm());
    const edited = structuredClone(DEFAULT_CONTENT.contact);
    edited.sidebar.photo = `media:${item.id}`;
    await savePageContent(actor, 'contact', edited);

    await expect(deleteMedia(actor, item.id)).rejects.toBeInstanceOf(ConflictError);
    await savePageContent(actor, 'contact', DEFAULT_CONTENT.contact);
    await deleteMedia(actor, item.id);
    expect(await db.mediaAsset.count()).toBe(0);
    expect(await db.storedFile.count({ where: { id: item.fileId } })).toBe(0);
  });
});
