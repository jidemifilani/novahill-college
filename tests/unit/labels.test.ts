import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * A raw <input>, <select> or <textarea> does not pick up its label from
 * <Field> the way the components in ui/form do, so each must carry an id or
 * its own aria-label (or sit inside its <label>). Without one, a screen reader
 * says only "button" or "edit".
 */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => path.join('src', file));

/** Opening tags, with any > inside {expressions} skipped. */
const openingTags = (source: string, name: string): { tag: string; index: number }[] => {
  const tags: { tag: string; index: number }[] = [];
  const start = new RegExp(`<${name}(?=[\\s/>])`, 'g');
  for (let match = start.exec(source); match; match = start.exec(source)) {
    let depth = 0;
    let end = match.index;
    while (end < source.length) {
      const char = source[end];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
      end += 1;
    }
    tags.push({ tag: source.slice(match.index, end), index: match.index });
  }
  return tags;
};

const insideLabel = (source: string, index: number) =>
  source.lastIndexOf('<label', index) > source.lastIndexOf('</label>', index);

const unnamed = (source: string) =>
  ['input', 'select', 'textarea'].flatMap((name) =>
    openingTags(source, name)
      .filter(
        ({ tag, index }) =>
          !/type="(hidden|submit)"/.test(tag) &&
          !/\{\.\.\.\w+\}/.test(tag) &&
          !/\s(id|aria-label|aria-labelledby|aria-hidden)[=\s{]/.test(tag) &&
          !insideLabel(source, index),
      )
      .map(({ tag }) => tag.replace(/\s+/g, ' ').slice(0, 80)),
  );

describe('every form control has a name', () => {
  it('reads the source it should', () => {
    expect(files.length).toBeGreaterThan(150);
    const all = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    expect(openingTags(all, 'input').length).toBeGreaterThan(10);
  });

  it('would notice one without', () => {
    expect(unnamed('<Field id="a"><input type="file" onChange={() => 1} /></Field>')).toHaveLength(
      1,
    );
    expect(unnamed('<input id="a" type="file" />')).toEqual([]);
    expect(unnamed('<label>Name <input type="text" /></label>')).toEqual([]);
  });

  it.each(files)('%s', (file) => {
    expect(unnamed(readFileSync(file, 'utf8'))).toEqual([]);
  });
});
