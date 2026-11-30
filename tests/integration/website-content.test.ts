import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import { ConflictError, ForbiddenError, ValidationError } from '@/lib/api/errors';
import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { db } from '@/lib/db';
import { newsSchema } from '@/lib/validation/admin';
import { createNews, getPublishedNews, latestNews, updateNews } from '@/server/content-service';
import { buildImageLibrary } from '@/server/image-library';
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

describe('content saved before a field existed', () => {
  beforeEach(resetDatabase);

  it('keeps the saved words and fills only the new field', async () => {
    const { highlight: _highlight, ...oldHero } = DEFAULT_CONTENT.home.hero;
    const { photos: _photos, ...oldPictures } = DEFAULT_CONTENT.home.pictures;
    await db.setting.create({
      data: {
        key: 'content.home',
        value: {
          hero: { ...oldHero, title: 'Our own headline' },
          pictures: { ...oldPictures, title: 'Our own pictures heading' },
        },
      },
    });
    const home = await getPageContent('home');
    expect(home.hero.title).toBe('Our own headline');
    expect(home.hero.highlight).toBe(DEFAULT_CONTENT.home.hero.highlight);
    expect(home.pictures.title).toBe('Our own pictures heading');
    expect(home.pictures.photos).toEqual(DEFAULT_CONTENT.home.pictures.photos);
  });

  it('still falls back for a section that is truly broken', async () => {
    await db.setting.create({
      data: { key: 'content.home', value: { hero: { title: 42 }, cta: 'nonsense' } },
    });
    const home = await getPageContent('home');
    expect(home.hero).toEqual(DEFAULT_CONTENT.home.hero);
    expect(home.cta).toEqual(DEFAULT_CONTENT.home.cta);
  });
});

describe('news cover photos', () => {
  beforeEach(resetDatabase);

  const story = (extra: Record<string, unknown> = {}) => ({
    title: 'Robotics club takes gold at the State STEM Challenge',
    excerpt: 'Five students built a solar-powered rover that impressed the judges.',
    body: 'The team spent two terms designing, building and testing their rover before the final.',
    category: 'ACADEMICS',
    publish: true,
    ...extra,
  });

  it('matches the headline when no cover is chosen, and survives the form round trip', async () => {
    const { actor } = await createStaff('communications');
    // The form sends what the shared schema returns; the server parses that again.
    const sent = newsSchema.parse(story({ coverImage: '' }));
    await createNews(actor, JSON.parse(JSON.stringify(sent)));

    expect((await db.newsPost.findFirstOrThrow()).coverImage).toBeNull();
    const [card] = await latestNews(1);
    expect(card?.cover.alt).toMatch(/robot rover/i);
    expect(card?.cover.credit).toBeTruthy();
    expect((await getPublishedNews(card?.slug ?? ''))?.cover?.alt).toBe(card?.cover.alt);
  });

  it('saves, shows and audits a chosen cover, and clears it again', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await pictureForm());
    const post = await createNews(actor, story());

    await updateNews(actor, post.id, story({ coverImage: `media:${picture.id}` }));
    const [card] = await latestNews(1);
    expect(card?.cover.src).toBe(`/files/${picture.fileId}`);
    const entry = await db.auditLog.findFirstOrThrow({
      where: { entityType: 'NewsPost', action: 'UPDATE' },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(entry)).toContain(`media:${picture.id}`);

    await updateNews(actor, post.id, story({ coverImage: '' }));
    expect((await db.newsPost.findFirstOrThrow()).coverImage).toBeNull();
  });

  it('refuses a cover that does not exist', async () => {
    const { actor } = await createStaff('communications');
    for (const coverImage of [
      'builtin:no-such-photo',
      'media:11111111-2222-4333-8444-555555555555',
      'https://example.com/photo.jpg',
      'javascript:alert(1)',
    ]) {
      await expect(createNews(actor, story({ coverImage })), coverImage).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
    expect(await db.newsPost.count()).toBe(0);
  });

  it('protects a picture in use, and never shows a broken cover if one goes missing', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await pictureForm());
    const post = await createNews(actor, story({ coverImage: `media:${picture.id}` }));
    await expect(deleteMedia(actor, picture.id)).rejects.toBeInstanceOf(ConflictError);

    // Archived stories do not hold pictures back; restoring one falls back to a match.
    await db.newsPost.update({ where: { id: post.id }, data: { deletedAt: new Date() } });
    await deleteMedia(actor, picture.id);
    await db.newsPost.update({ where: { id: post.id }, data: { deletedAt: null } });
    const [card] = await latestNews(1);
    expect(card?.cover.alt).toMatch(/robot rover/i);
  });

  it('lets news editors choose pictures but not upload them', async () => {
    const { actor } = await createStaff('communications');
    await uploadMedia(actor, await pictureForm());
    const newsOnly = {
      ...actor,
      permissions: [...actor.permissions].filter((permission) => permission !== 'content.manage'),
    };
    const library = await buildImageLibrary(newsOnly);
    expect(library.some((image) => image.group === 'media')).toBe(true);
    expect(library.some((image) => image.group === 'builtin')).toBe(true);
    await expect(uploadMedia(newsOnly, await pictureForm())).rejects.toBeInstanceOf(ForbiddenError);

    const { actor: bursar } = await createStaff('bursar');
    await expect(buildImageLibrary(bursar)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
