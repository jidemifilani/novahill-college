import { describe, expect, it } from 'vitest';

import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { fillTokens, paragraphsOf, type TokenValues } from '@/lib/content/fields';
import { collectImageRefs, parseImageRef } from '@/lib/content/image-ref';
import { CONTENT_PAGE_KEYS } from '@/lib/content/pages';
import { pageSchema } from '@/lib/content/schema';

const tokens: TokenValues = {
  school: 'Novahill College',
  short: 'Novahill',
  motto: 'Knowledge',
  founded: '2004',
  years: '22',
  students: '840',
  session: '2027/2028',
  waec: '96',
};

describe('website content', () => {
  it('ships defaults that pass every page schema (so a fresh site always renders)', () => {
    for (const key of CONTENT_PAGE_KEYS) {
      const result = pageSchema(key).safeParse(DEFAULT_CONTENT[key]);
      expect(result.success, `${key}: ${JSON.stringify(result.error?.issues.slice(0, 2))}`).toBe(
        true,
      );
    }
  });

  it('only points default pictures at photos that exist', () => {
    for (const key of CONTENT_PAGE_KEYS) {
      for (const ref of collectImageRefs(DEFAULT_CONTENT[key])) {
        expect(parseImageRef(ref), `${key}: ${ref}`).not.toBeNull();
      }
    }
  });

  it('fills placeholders and leaves unknown ones alone', () => {
    expect(fillTokens('{school}, founded {founded}, {nonsense}', tokens)).toBe(
      'Novahill College, founded 2004, {nonsense}',
    );
    expect(paragraphsOf('One.\n\n\nTwo.\n  \nThree.')).toEqual(['One.', 'Two.', 'Three.']);
  });

  it('refuses broken edits: empty headings, unknown photos, too few slides, overlong text', () => {
    const home = structuredClone(DEFAULT_CONTENT.home);
    const check = (mutate: (value: typeof home) => void) => {
      const copy = structuredClone(home);
      mutate(copy);
      return pageSchema('home').safeParse(copy).success;
    };
    expect(check(() => undefined)).toBe(true);
    expect(check((value) => void (value.hero.title = '   '))).toBe(false);
    expect(check((value) => void (value.hero.slides[0]!.image = 'builtin:not-a-photo'))).toBe(
      false,
    );
    expect(check((value) => void (value.hero.slides[0]!.image = 'media:not-a-uuid'))).toBe(false);
    expect(check((value) => void (value.hero.slides = []))).toBe(false);
    expect(check((value) => void (value.hero.intro = 'x'.repeat(401)))).toBe(false);
    // Optional fields may be empty.
    expect(check((value) => void (value.why.eyebrow = ''))).toBe(true);
  });
});
