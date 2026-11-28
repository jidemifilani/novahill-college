import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { creditLine, PHOTO_CREDITS, type PhotoKey } from '@/content/photo-credits';

const PHOTO_DIR = path.join(process.cwd(), 'src', 'assets', 'photos');
// Licences that allow use on a website with attribution (no NC/ND), or the
// school's own photos ("© Novahill College").
const ALLOWED = /^(CC0|Public domain|CC BY(-SA)? [1-4]\.0|© .+)$/;

describe('website photo credits', () => {
  const keys = Object.keys(PHOTO_CREDITS) as PhotoKey[];

  it('has a file, an author, a source and an allowed licence for every photo', () => {
    for (const key of keys) {
      const credit = PHOTO_CREDITS[key];
      expect(existsSync(path.join(PHOTO_DIR, `${key}.jpg`)), key).toBe(true);
      expect(credit.author.trim().length, key).toBeGreaterThan(0);
      expect(credit.alt.trim().length, key).toBeGreaterThan(10);
      expect(credit.license, key).toMatch(ALLOWED);
      expect(credit.licenseUrl, key).toMatch(/^https:\/\//);
      expect(credit.source, key).toMatch(/^https:\/\//);
    }
  });

  it('credits every photo file in the folder (nothing used without attribution)', () => {
    const files = readdirSync(PHOTO_DIR).filter((file) => file.endsWith('.jpg'));
    expect(files.map((file) => file.replace(/\.jpg$/, '')).sort()).toEqual([...keys].sort());
  });

  it('formats a short credit line', () => {
    const key = keys[0] as PhotoKey;
    expect(creditLine(key)).toBe(`Photo: ${PHOTO_CREDITS[key].author}, ${PHOTO_CREDITS[key].license}`);
  });
});
