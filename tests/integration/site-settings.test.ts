import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import { ConflictError, ForbiddenError, ValidationError } from '@/lib/api/errors';
import { APP_ICON_VARIANTS, type AppIconVariant } from '@/lib/app-icon';
import { DEFAULT_CONTENT_SETTINGS } from '@/lib/content-settings';
import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { db } from '@/lib/db';
import { NO_EDITS } from '@/lib/picture-edit';
import { DEFAULT_SITE_THEME } from '@/lib/site-theme/theme';
import { buildImageLibrary } from '@/server/image-library';
import { deleteMedia, editMedia, uploadMedia } from '@/server/media-service';
import { getPageContent, resolveImages, setPagePicture } from '@/server/site-content';
import {
  getContentSettings,
  getSiteLogo,
  getSiteTheme,
  updateContentSettings,
  updateSiteTheme,
} from '@/server/site-settings';
import { appIconVersion, renderAppIcon } from '@/server/site-images';

import { createStaff, resetDatabase } from './helpers';

const GHOST = 'media:00000000-0000-4000-8000-000000000000';

/** A picture with a red left half and a blue right half, so turns and mirrors can be seen. */
const halves = async (width = 1200, height = 800) =>
  sharp({ create: { width, height, channels: 3, background: { r: 220, g: 20, b: 20 } } })
    .composite([
      {
        input: await sharp({
          create: { width: width / 2, height, channels: 3, background: { r: 20, g: 20, b: 220 } },
        })
          .png()
          .toBuffer(),
        left: width / 2,
        top: 0,
      },
    ])
    .png()
    .toBuffer();

const form = async (bytes?: Buffer) => {
  const data = new FormData();
  data.set(
    'file',
    new File([new Uint8Array(bytes ?? (await halves()))], 'halves.png', { type: 'image/png' }),
  );
  data.set('altText', 'A red half and a blue half');
  data.set('consent', 'yes');
  return data;
};

/** 'red' or 'blue' at a point, given as fractions of the stored picture. */
const colourAt = async (fileId: string, x: number, y: number) => {
  const file = await db.storedFile.findUniqueOrThrow({ where: { id: fileId } });
  const { data, info } = await sharp(Buffer.from(file.data))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at =
    (Math.min(info.height - 1, Math.floor(y * info.height)) * info.width +
      Math.min(info.width - 1, Math.floor(x * info.width))) *
    info.channels;
  return (data[at] ?? 0) > (data[at + 2] ?? 0) ? 'red' : 'blue';
};

describe('site theme', () => {
  beforeEach(resetDatabase);

  it('is the original until saved, then what was saved, with the change in the audit log', async () => {
    expect(await getSiteTheme()).toEqual(DEFAULT_SITE_THEME);
    const { actor } = await createStaff('communications');
    const next = {
      ...DEFAULT_SITE_THEME,
      preset: 'royal-navy' as const,
      corners: 'square' as const,
    };
    await updateSiteTheme(actor, next);
    expect(await getSiteTheme()).toEqual(next);

    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: 'site.theme' } });
    expect(audit).toMatchObject({ action: 'SETTING_UPDATED', entityLabel: 'Site theme' });
    expect(audit.before).toEqual({ preset: 'campus-bright', corners: 'round' });
    expect(audit.after).toEqual({ preset: 'royal-navy', corners: 'square' });
  });

  it('belongs to staff with theme.manage', async () => {
    const { actor: teacher } = await createStaff('teacher');
    await expect(updateSiteTheme(teacher, DEFAULT_SITE_THEME)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    const { actor: admissions } = await createStaff('admissions_officer');
    await expect(updateSiteTheme(admissions, DEFAULT_SITE_THEME)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(await db.setting.count({ where: { key: 'site.theme' } })).toBe(0);
  });

  it('refuses anything that is not on its lists, and a logo that does not exist', async () => {
    const { actor } = await createStaff('principal');
    for (const bad of [
      { preset: 'red;}body{display:none' },
      { brandHue: 400 },
      { brandHue: '150' },
      { font: 'Comic Sans' },
      { logo: 'https://evil.example/logo.svg' },
      { logo: 'builtin:school-hall' },
      { logo: GHOST },
    ]) {
      await expect(
        updateSiteTheme(actor, { ...DEFAULT_SITE_THEME, ...bad }),
        JSON.stringify(bad),
      ).rejects.toBeInstanceOf(ValidationError);
    }
  });

  it('keeps the good parts of a damaged theme', async () => {
    await db.setting.create({
      data: {
        key: 'site.theme',
        value: { preset: 'burgundy', corners: 'spiky', font: 'classic', brandHue: 'red' },
      },
    });
    expect(await getSiteTheme()).toEqual({
      ...DEFAULT_SITE_THEME,
      preset: 'burgundy',
      font: 'classic',
    });
  });

  it('uses an uploaded logo, protects it from deletion, and follows its edits', async () => {
    const { actor } = await createStaff('communications');
    const logo = await uploadMedia(actor, await form());
    await updateSiteTheme(actor, { ...DEFAULT_SITE_THEME, logo: `media:${logo.id}` });
    expect(await getSiteLogo()).toMatchObject({ fileId: logo.fileId, width: 1200, height: 800 });
    await expect(deleteMedia(actor, logo.id)).rejects.toBeInstanceOf(ConflictError);

    const edited = await editMedia(actor, logo.id, {
      edits: { ...NO_EDITS, crop: { x: 0, y: 0, width: 0.5, height: 1 } },
      focusX: 50,
      focusY: 50,
    });
    expect(await getSiteLogo()).toMatchObject({ fileId: edited.fileId, width: 600, height: 800 });
  });

  it('draws the app icons in the theme, at a new address whenever the theme changes', async () => {
    const { actor } = await createStaff('communications');
    const background = async (preset: 'campus-bright' | 'royal-purple') => {
      await updateSiteTheme(actor, { ...DEFAULT_SITE_THEME, preset });
      const { data } = await sharp(Buffer.from(await renderAppIcon('maskable-512')))
        .raw()
        .toBuffer({ resolveWithObject: true });
      return [data[0], data[1], data[2]];
    };
    const [red, green] = await background('campus-bright');
    expect(green).toBeGreaterThan(red!);
    const before = await appIconVersion();
    const [red2, green2, blue2] = await background('royal-purple');
    expect(blue2).toBeGreaterThan(green2!);
    expect(red2).toBeGreaterThan(green2!);
    expect(await appIconVersion()).not.toBe(before);
  });

  it('draws every icon, with the logo once there is one', async () => {
    const { actor } = await createStaff('communications');
    const logo = await uploadMedia(actor, await form());
    const middle = async (variant: AppIconVariant) => {
      const png = Buffer.from(await renderAppIcon(variant));
      const { format, width, height } = await sharp(png).metadata();
      expect({ format, width, height }).toEqual({
        format: 'png',
        width: APP_ICON_VARIANTS[variant].size,
        height: APP_ICON_VARIANTS[variant].size,
      });
      const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      const at =
        (Math.floor(info.height / 2) * info.width + Math.floor(info.width * 0.4)) * info.channels;
      return (data[at] ?? 0) > 150 && (data[at + 1] ?? 255) < 90 && (data[at + 2] ?? 255) < 90;
    };
    const variants = Object.keys(APP_ICON_VARIANTS) as AppIconVariant[];
    for (const variant of variants) await renderAppIcon(variant);
    await updateSiteTheme(actor, { ...DEFAULT_SITE_THEME, logo: `media:${logo.id}` });
    // Left of centre is the logo's red half.
    for (const variant of variants) expect(await middle(variant), variant).toBe(true);
  });
});

describe('content settings', () => {
  beforeEach(resetDatabase);

  it('saves, audits only what changed, and belongs to staff with content.manage', async () => {
    const { actor } = await createStaff('communications');
    const next = structuredClone(DEFAULT_CONTENT_SETTINGS);
    next.announcement = { ...next.announcement, enabled: true, text: 'Open day on Saturday' };
    next.homeSections.reverse();
    next.menu[1]!.visible = false;
    expect(await updateContentSettings(actor, next)).toEqual(next);
    expect(await getContentSettings()).toEqual(next);

    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: 'site.content' } });
    expect(Object.keys(audit.after as object).sort()).toEqual([
      'announcement',
      'homeSections',
      'menu',
    ]);

    const { actor: teacher } = await createStaff('teacher');
    await expect(updateContentSettings(teacher, next)).rejects.toBeInstanceOf(ForbiddenError);
    // The theme is a separate permission, so one does not imply the other.
    await expect(
      updateContentSettings({ ...actor, permissions: ['theme.manage'] }, next),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      updateSiteTheme({ ...actor, permissions: ['content.manage'] }, DEFAULT_SITE_THEME),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('adds new sections and pages to a list saved before they existed', async () => {
    const value = structuredClone(DEFAULT_CONTENT_SETTINGS) as unknown as Record<string, unknown[]>;
    const [first, second, ...rest] = DEFAULT_CONTENT_SETTINGS.homeSections;
    value.homeSections = [
      second,
      { ...first, visible: false },
      { key: 'removed-section', visible: true },
      ...rest.slice(0, -1),
    ];
    value.menu = DEFAULT_CONTENT_SETTINGS.menu.slice(1);
    await db.setting.create({ data: { key: 'site.content', value: value as object } });

    const saved = await getContentSettings();
    expect(saved.homeSections.map((item) => item.key)).toEqual([
      second!.key,
      first!.key,
      ...rest.map((item) => item.key),
    ]);
    expect(saved.homeSections[1]!.visible).toBe(false);
    expect(saved.menu.map((item) => item.href)).toEqual([
      ...DEFAULT_CONTENT_SETTINGS.menu.slice(1).map((item) => item.href),
      DEFAULT_CONTENT_SETTINGS.menu[0]!.href,
    ]);
  });

  it('keeps the good parts of damaged settings', async () => {
    const value = {
      ...structuredClone(DEFAULT_CONTENT_SETTINGS),
      announcement: {
        ...DEFAULT_CONTENT_SETTINGS.announcement,
        enabled: true,
        text: 'Hello all',
        linkLabel: 'Go',
        linkHref: 'javascript:alert(1)',
      },
      footer: { ...DEFAULT_CONTENT_SETTINGS.footer, note: 'A day school in Abeokuta.' },
    };
    await db.setting.create({ data: { key: 'site.content', value } });
    const saved = await getContentSettings();
    // A link that is not safe takes the whole announcement down, never the page.
    expect(saved.announcement).toEqual(DEFAULT_CONTENT_SETTINGS.announcement);
    expect(saved.footer.note).toBe('A day school in Abeokuta.');
  });

  it('refuses a link-preview picture that does not exist, and protects one that does', async () => {
    const { actor } = await createStaff('communications');
    const next = structuredClone(DEFAULT_CONTENT_SETTINGS);
    next.sharing.image = GHOST;
    await expect(updateContentSettings(actor, next)).rejects.toBeInstanceOf(ValidationError);

    const picture = await uploadMedia(actor, await form());
    next.sharing.image = `media:${picture.id}`;
    await updateContentSettings(actor, next);
    await expect(deleteMedia(actor, picture.id)).rejects.toBeInstanceOf(ConflictError);
  });
});

describe('editing a picture', () => {
  beforeEach(resetDatabase);

  const edit = (change: object, focus = { focusX: 50, focusY: 50 }) => ({
    edits: { ...NO_EDITS, ...change },
    ...focus,
  });

  it('crops to the part kept, at a new address, with the original untouched', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const right = await editMedia(
      actor,
      picture.id,
      edit({ crop: { x: 0.5, y: 0, width: 0.5, height: 1 } }),
    );
    expect(right).toMatchObject({ width: 600, height: 800, originalFileId: picture.fileId });
    expect(right.fileId).not.toBe(picture.fileId);
    expect(await colourAt(right.fileId, 0.05, 0.5)).toBe('blue');
    expect(await colourAt(picture.fileId, 0.05, 0.5)).toBe('red');
  });

  it('turns clockwise and then mirrors, as the preview does', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    // Red on the left, turned clockwise, is red on top.
    const turned = await editMedia(actor, picture.id, edit({ rotate: 90 }));
    expect(turned).toMatchObject({ width: 800, height: 1200 });
    expect(await colourAt(turned.fileId, 0.5, 0.1)).toBe('red');
    expect(await colourAt(turned.fileId, 0.5, 0.9)).toBe('blue');

    const mirrored = await editMedia(actor, picture.id, edit({ flip: true }));
    expect(await colourAt(mirrored.fileId, 0.1, 0.5)).toBe('blue');

    // Mirroring after the turn leaves top and bottom where they were. A mirror
    // before the turn would swap them.
    const both = await editMedia(actor, picture.id, edit({ rotate: 90, flip: true }));
    expect(await colourAt(both.fileId, 0.5, 0.1)).toBe('red');
  });

  it('always works from the original, so edits never pile up', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const half = edit({ crop: { x: 0, y: 0, width: 0.5, height: 1 } });
    const first = await editMedia(actor, picture.id, half);
    const again = await editMedia(actor, picture.id, half);
    expect(again.width).toBe(600);
    // The version it replaces is removed; the original and the new one remain.
    expect(await db.storedFile.findUnique({ where: { id: first.fileId } })).toBeNull();
    expect(await db.storedFile.count({ where: { purpose: 'site_image' } })).toBe(2);
  });

  it('goes back to the original exactly', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    await editMedia(
      actor,
      picture.id,
      edit({ rotate: 90, brightness: 120 }, { focusX: 10, focusY: 20 }),
    );
    const back = await editMedia(actor, picture.id, edit({}));
    expect(back).toMatchObject({
      fileId: picture.fileId,
      originalFileId: null,
      edits: null,
      width: 1200,
      height: 800,
      focusX: 50,
      focusY: 50,
    });
    expect(await db.storedFile.count({ where: { purpose: 'site_image' } })).toBe(1);
  });

  it('saves a point to keep in view without touching the picture', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const after = await editMedia(actor, picture.id, edit({}, { focusX: 20, focusY: 80 }));
    expect(after.fileId).toBe(picture.fileId);
    const images = await resolveImages({ hero: { image: `media:${picture.id}` } });
    expect(images.get(`media:${picture.id}`)?.focus).toBe('20% 80%');
  });

  it('refuses a crop too small to look good', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    await expect(
      editMedia(actor, picture.id, edit({ crop: { x: 0, y: 0, width: 0.1, height: 0.1 } })),
    ).rejects.toBeInstanceOf(ValidationError);
    expect((await db.mediaAsset.findUniqueOrThrow({ where: { id: picture.id } })).fileId).toBe(
      picture.fileId,
    );
  });

  it('needs content.manage, and removes both files with the picture', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const { actor: teacher } = await createStaff('teacher');
    await expect(editMedia(teacher, picture.id, edit({ flip: true }))).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await editMedia(actor, picture.id, edit({ flip: true }));
    await deleteMedia(actor, picture.id);
    expect(await db.storedFile.count({ where: { purpose: 'site_image' } })).toBe(0);
  });

  it('offers edited pictures in the library with what is needed to edit them again', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const after = await editMedia(
      actor,
      picture.id,
      edit({ brightness: 120 }, { focusX: 30, focusY: 40 }),
    );
    const item = (await buildImageLibrary(actor)).find((image) => image.group === 'media');
    expect(item).toMatchObject({
      ref: `media:${picture.id}`,
      src: `/files/${after.fileId}`,
      focus: '30% 40%',
      editable: { id: picture.id, originalSrc: `/files/${picture.fileId}`, focusX: 30 },
    });
  });
});

describe('swapping one picture on a page', () => {
  beforeEach(resetDatabase);

  it('changes that picture only, and says what it was so it can be undone', async () => {
    const { actor } = await createStaff('communications');
    const picture = await uploadMedia(actor, await form());
    const was = DEFAULT_CONTENT.home.hero.slides[1]!.image;
    const result = await setPagePicture(actor, 'home', {
      path: 'hero.slides.1.image',
      ref: `media:${picture.id}`,
    });
    expect(result.previous).toBe(was);
    const content = await getPageContent('home');
    const expected = structuredClone(DEFAULT_CONTENT.home);
    expected.hero.slides[1]!.image = `media:${picture.id}`;
    expect(content).toEqual(expected);

    await setPagePicture(actor, 'home', { path: 'hero.slides.1.image', ref: result.previous });
    expect(await getPageContent('home')).toEqual(DEFAULT_CONTENT.home);
    expect(await db.auditLog.count({ where: { entityType: 'PageContent' } })).toBe(2);
  });

  it('only ever writes to a picture, and only a picture that exists', async () => {
    const { actor } = await createStaff('communications');
    for (const [path, ref] of [
      ['hero.title', 'builtin:school-hall'],
      ['hero.slides.0.caption', 'builtin:school-hall'],
      ['hero.slides.99.image', 'builtin:school-hall'],
      ['__proto__.polluted', 'builtin:school-hall'],
      ['constructor.prototype.polluted', 'builtin:school-hall'],
      ['hero.slides.0.image', 'builtin:no-such-photo'],
      ['hero.slides.0.image', GHOST],
      ['hero.slides.0.image', ''],
      ['hero.slides.0.image', 'https://evil.example/x.png'],
    ] as const) {
      await expect(
        setPagePicture(actor, 'home', { path, ref }),
        `${path} ${ref}`,
      ).rejects.toBeInstanceOf(ValidationError);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(await db.setting.count({ where: { key: 'content.home' } })).toBe(0);
  });

  it('can empty an optional picture, and needs content.manage', async () => {
    const { actor } = await createStaff('communications');
    await setPagePicture(actor, 'careers', { path: 'intro.photo', ref: '' });
    expect((await getPageContent('careers')).intro.photo).toBe('');
    const { actor: teacher } = await createStaff('teacher');
    await expect(
      setPagePicture(teacher, 'careers', { path: 'intro.photo', ref: 'builtin:school-hall' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
