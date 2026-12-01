import { describe, expect, it } from 'vitest';

import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { CONTENT_PAGE_KEYS, CONTENT_PAGES } from '@/lib/content/pages';
import { pictureSlots } from '@/lib/content/picture-slots';
import { cropFor, isUnedited, NO_EDITS, PICTURE_SHAPES, turnedSize } from '@/lib/picture-edit';
import type { PictureShape } from '@/lib/picture-edit';
import { pagePictureSchema, pictureEditSchema } from '@/lib/validation/media-edit';

const SIZES = [
  { width: 1600, height: 900 },
  { width: 900, height: 1600 },
  { width: 1000, height: 1000 },
  { width: 2400, height: 600 },
];

describe('cropping a picture', () => {
  it('always stays inside the picture, at the shape asked for, and passes the server', () => {
    for (const size of SIZES) {
      for (const shape of Object.keys(PICTURE_SHAPES) as PictureShape[]) {
        for (const zoom of [1, 1.35, 4]) {
          for (const [cx, cy] of [
            [0, 0],
            [0.5, 0.5],
            [1, 1],
            [0.2, 0.9],
          ] as const) {
            const crop = cropFor(size, shape, zoom, cx, cy);
            expect(crop.x).toBeGreaterThanOrEqual(0);
            expect(crop.y).toBeGreaterThanOrEqual(0);
            expect(crop.x + crop.width).toBeLessThanOrEqual(1 + 1e-9);
            expect(crop.y + crop.height).toBeLessThanOrEqual(1 + 1e-9);
            const ratio = (crop.width * size.width) / (crop.height * size.height);
            expect(ratio).toBeCloseTo(PICTURE_SHAPES[shape].ratio ?? size.width / size.height, 5);
            const edits = { ...NO_EDITS, crop };
            expect(pictureEditSchema.safeParse({ edits, focusX: 50, focusY: 50 }).success).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it('centres on the chosen point when there is room', () => {
    const crop = cropFor({ width: 1600, height: 900 }, 'square', 2, 0.6, 0.4);
    expect(crop.x + crop.width / 2).toBeCloseTo(0.6, 5);
    expect(crop.y + crop.height / 2).toBeCloseTo(0.4, 5);
  });

  it('knows when nothing has changed, so the original is used as it is', () => {
    expect(isUnedited(NO_EDITS)).toBe(true);
    expect(isUnedited({ ...NO_EDITS, flip: true })).toBe(false);
    expect(isUnedited({ ...NO_EDITS, rotate: 180 })).toBe(false);
    expect(isUnedited({ ...NO_EDITS, brightness: 101 })).toBe(false);
    expect(isUnedited({ ...NO_EDITS, crop: { x: 0, y: 0, width: 0.9, height: 1 } })).toBe(false);
  });

  it('swaps the sides of a picture turned on its side', () => {
    expect(turnedSize(1600, 900, 90)).toEqual({ width: 900, height: 1600 });
    expect(turnedSize(1600, 900, 180)).toEqual({ width: 1600, height: 900 });
  });

  it('refuses edits outside what the editor offers', () => {
    const attempt = (change: object, focus: object = {}) =>
      pictureEditSchema.safeParse({
        edits: { ...NO_EDITS, ...change },
        focusX: 50,
        focusY: 50,
        ...focus,
      }).success;
    expect(attempt({})).toBe(true);
    expect(attempt({ rotate: 45 })).toBe(false);
    expect(attempt({ crop: { x: 0.6, y: 0, width: 0.5, height: 1 } })).toBe(false);
    expect(attempt({ crop: { x: 0, y: 0, width: 0, height: 1 } })).toBe(false);
    expect(attempt({ brightness: 500 })).toBe(false);
    expect(attempt({}, { focusX: 101 })).toBe(false);
  });
});

describe('the pictures on each page', () => {
  it('finds every picture on every page, each at a path that leads to it', () => {
    let found = 0;
    for (const key of CONTENT_PAGE_KEYS) {
      const content = DEFAULT_CONTENT[key] as unknown as Record<string, unknown>;
      const slots = pictureSlots(CONTENT_PAGES[key], content);
      expect(new Set(slots.map((slot) => slot.path)).size).toBe(slots.length);
      for (const slot of slots) {
        const value = slot.path
          .split('.')
          .reduce<unknown>((at, part) => (at as Record<string, unknown>)[part], content);
        expect(String(value ?? ''), `${key} ${slot.path}`).toBe(slot.ref);
        expect(pagePictureSchema.safeParse({ path: slot.path, ref: slot.ref }).success).toBe(true);
        found += 1;
      }
      // Nothing that looks like a picture is missing from the board.
      const refs = JSON.stringify(content).match(/"(?:builtin|media):[^"]+"/g) ?? [];
      expect(slots.filter((slot) => slot.ref).length, key).toBe(refs.length);
    }
    expect(found).toBeGreaterThan(30);
  });

  it('refuses paths that could reach anything but a field on the page', () => {
    for (const path of ['', 'hero', '../hero', 'hero..image', 'hero.slides[0].image', 'a b.c']) {
      expect(pagePictureSchema.safeParse({ path, ref: '' }).success, path).toBe(false);
    }
  });
});
