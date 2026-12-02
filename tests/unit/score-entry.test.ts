import { describe, expect, it } from 'vitest';

import { APP_AREAS, appName, isAppArea, manifestPath, type AppArea } from '@/lib/app-areas';
import { remarkIdeas } from '@/lib/remark-ideas';
import {
  isFinished,
  matchesFind,
  placePaste,
  readScore,
  type SheetStudent,
} from '@/lib/score-entry';
import { scoreChangesSchema } from '@/lib/validation/admin';
import { detectIntent } from '@/lib/whatsapp/text';

describe('reading a typed score', () => {
  it.each([
    ['15', 'ca1', 15],
    [' 7 ', 'ca2', 7],
    ['0', 'exam', 0],
    ['20', 'ca1', 20],
    ['60', 'exam', 60],
    ['', 'ca1', null],
    ['   ', 'exam', null],
  ] as const)('%j in %s is %j', (text, part, value) => {
    expect(readScore(text, part)).toBe(value);
  });

  it.each([
    ['21', 'ca1'],
    ['61', 'exam'],
    ['-1', 'ca1'],
    ['12.5', 'ca2'],
    ['AB', 'exam'],
    ['1e1', 'ca1'],
    ['1000', 'exam'],
    ['१५', 'ca1'],
  ] as const)('%j in %s is not a score', (text, part) => {
    expect(readScore(text, part)).toBe('invalid');
  });

  it('knows when no more digits can follow', () => {
    // Out of 20: a 1 or a 2 may become 10 to 20, and a 0 may be 05.
    expect(['0', '1', '2'].map((text) => isFinished(text, 'ca1'))).toEqual([false, false, false]);
    expect(['3', '9', '10', '20', '05'].every((text) => isFinished(text, 'ca1'))).toBe(true);
    // Out of 60.
    expect(['1', '5', '6'].some((text) => isFinished(text, 'exam'))).toBe(false);
    expect(['7', '9', '45', '60'].every((text) => isFinished(text, 'exam'))).toBe(true);
    // Never move on from a mistake or an empty box.
    expect(['', '25', 'x', '99'].some((text) => isFinished(text, 'ca1'))).toBe(false);
  });
});

const CLASS: SheetStudent[] = [
  { studentId: 's1', admissionNumber: 'NHC/2026/0001', name: 'Adeyemi, Tolu' },
  { studentId: 's2', admissionNumber: 'NHC/2026/0002', name: 'Bello, Amina' },
  { studentId: 's3', admissionNumber: 'NHC/2026/0003', name: 'Ọlájídé, Ṣadé' },
  { studentId: 's4', admissionNumber: 'NHC/2026/0004', name: 'Okafor, Chidi' },
];

describe('finding a student', () => {
  const found = (find: string) =>
    CLASS.filter((student) => matchesFind(find, student)).map((student) => student.studentId);

  it.each([
    ['olajide', ['s3']],
    ['Ṣadé', ['s3']],
    ['sade ola', ['s3']],
    ['okafor, chidi', ['s4']],
    ['AMINA', ['s2']],
    ['nhc/2026/0001', ['s1']],
    ['0004', ['s4']],
    ['  bello  ', ['s2']],
    ['zzz', []],
  ])('%j', (find, ids) => {
    expect(found(find)).toEqual(ids);
  });
});

const place = (text: string, row = 0, part: 'ca1' | 'ca2' | 'exam' = 'ca1') =>
  placePaste(text, CLASS, { row, part });
const short = (result: ReturnType<typeof place>) =>
  result?.cells.map((cell) => `${cell.studentId}.${cell.part}=${cell.text}`);

describe('pasting from a spreadsheet', () => {
  it('leaves one value to the browser', () => {
    expect(place('15')).toBeNull();
    expect(place('15\n')).toBeNull();
  });

  it('fills a column down from the box pasted into', () => {
    expect(short(place('15\r\n12\r\n18\r\n'))).toEqual(['s1.ca1=15', 's2.ca1=12', 's3.ca1=18']);
    expect(short(place('15\n12', 2, 'exam'))).toEqual(['s3.exam=15', 's4.exam=12']);
  });

  it('fills a block to the right', () => {
    expect(short(place('15\t14\t50\n10\t9\t33'))).toEqual([
      's1.ca1=15',
      's1.ca2=14',
      's1.exam=50',
      's2.ca1=10',
      's2.ca2=9',
      's2.exam=33',
    ]);
  });

  it('never erases with a blank or a dash', () => {
    expect(short(place('15\n\n18'))).toEqual(['s1.ca1=15', 's3.ca1=18']);
    expect(short(place('15\t-\t50'))).toEqual(['s1.ca1=15', 's1.exam=50']);
  });

  it('says what did not fit', () => {
    expect(place('1\n2\n3\n4\n5\n6')).toMatchObject({ extra: 2 });
    expect(place('15\t14', 0, 'exam')).toMatchObject({ extra: 1 });
  });

  it('takes the decimals a spreadsheet adds, but shows real ones as they are', () => {
    expect(short(place('15.0\n12.00'))).toEqual(['s1.ca1=15', 's2.ca1=12']);
    expect(short(place('15.5\n12'))).toEqual(['s1.ca1=15.5', 's2.ca1=12']);
  });

  it('sends lines with admission numbers to the right student, in any order', () => {
    expect(short(place('nhc/2026/0004\t19\nNHC/2026/0001\t8'))).toEqual(['s4.ca1=19', 's1.ca1=8']);
  });

  it('matches names in either order, with accents, commas or a middle name', () => {
    expect(
      short(
        place(
          'Chidi Okafor\t19\nBello Amina Grace\t8\nolajide sade\t20\nAdeyemi, Tolu\t11',
          0,
          'ca2',
        ),
      ),
    ).toEqual(['s4.ca2=19', 's2.ca2=8', 's3.ca2=20', 's1.ca2=11']);
  });

  it('skips a heading row and a serial number column', () => {
    expect(short(place('S/N\tName\tTest 1\n1\tBello Amina\t8\n2\tOkafor Chidi\t19'))).toEqual([
      's2.ca1=8',
      's4.ca1=19',
    ]);
  });

  it('reports a name it does not know instead of guessing', () => {
    const result = place('Musa Ibrahim\t19\nBello Amina\t8');
    expect(short(result)).toEqual(['s2.ca1=8']);
    expect(result?.unmatched).toEqual(['Musa Ibrahim 19']);
  });

  it('never guesses between two students', () => {
    const twins: SheetStudent[] = [
      { studentId: 'a', admissionNumber: 'X1', name: 'Eze, Kene' },
      { studentId: 'b', admissionNumber: 'X2', name: 'Eze, Kene Paul' },
      { studentId: 'c', admissionNumber: 'X3', name: 'Eze, Kene' },
    ];
    const result = placePaste('Eze Kene\t10\nEze Kene Paul\t12', twins, { row: 0, part: 'ca1' });
    expect(result?.cells).toEqual([{ studentId: 'b', part: 'ca1', text: '12' }]);
    expect(result?.unmatched).toEqual(['Eze Kene 10']);
  });

  it('a single shared name is not enough to match', () => {
    expect(place('Amina\t8\nBello\t9')).toMatchObject({ cells: [] });
  });

  it('keeps what is not a score, so the sheet can mark it', () => {
    expect(short(place('NHC/2026/0001\t95'))).toEqual(['s1.ca1=95']);
  });
});

describe('the shared rules for saving single scores', () => {
  const id = '3f1a0c52-6f0e-4b7a-9c53-0f6f3f2a1b11';
  const base = { classId: id, subjectId: id, termId: id };
  const ok = (change: Record<string, unknown>) =>
    scoreChangesSchema.safeParse({
      ...base,
      changes: [{ studentId: id, part: 'ca1', value: 10, was: null, ...change }],
    }).success;

  it('accepts a score, an erased score, and its own output', () => {
    expect(ok({})).toBe(true);
    expect(ok({ value: null, was: 10 })).toBe(true);
    const once = scoreChangesSchema.parse({
      ...base,
      changes: [{ studentId: id, part: 'exam', value: 60, was: 0 }],
    });
    expect(scoreChangesSchema.parse(once)).toEqual(once);
  });

  it('refuses anything outside the marks for that part', () => {
    expect(ok({ value: 21 })).toBe(false);
    expect(ok({ part: 'exam', value: 60 })).toBe(true);
    expect(ok({ part: 'exam', value: 61 })).toBe(false);
    expect(ok({ value: -1 })).toBe(false);
    expect(ok({ value: 10.5 })).toBe(false);
    expect(ok({ part: 'total', value: 10 })).toBe(false);
    expect(ok({ was: undefined })).toBe(false);
  });

  it('refuses an empty list and the same box twice', () => {
    expect(scoreChangesSchema.safeParse({ ...base, changes: [] }).success).toBe(false);
    const change = { studentId: id, part: 'ca1', value: 1, was: null };
    expect(scoreChangesSchema.safeParse({ ...base, changes: [change, change] }).success).toBe(
      false,
    );
  });
});

describe('suggested remarks', () => {
  it('fit the result, and there are none until there is one', () => {
    expect(remarkIdeas(null, 'teacher')).toEqual([]);
    expect(remarkIdeas(82, 'teacher')[0]).toContain('excellent');
    expect(remarkIdeas(12, 'principal').length).toBeGreaterThan(0);
    for (const average of [0, 39.9, 40, 49.9, 50, 60, 74.9, 75, 100]) {
      for (const who of ['teacher', 'principal'] as const) {
        const ideas = remarkIdeas(average, who);
        expect(ideas.length).toBeGreaterThan(1);
        expect(new Set(ideas).size).toBe(ideas.length);
        for (const idea of ideas) {
          expect(idea.length).toBeLessThanOrEqual(600);
          // Nothing that assumes a boy or a girl.
          expect(idea).not.toMatch(/\b(he|she|his|her|him|boy|girl)\b/i);
        }
      }
    }
  });
});

describe('the three apps', () => {
  const areas = Object.keys(APP_AREAS) as AppArea[];

  it('each open their own place, from their own page', () => {
    expect(new Set(areas.map((area) => APP_AREAS[area].start)).size).toBe(3);
    expect(new Set(areas.map((area) => APP_AREAS[area].page)).size).toBe(3);
    expect(new Set(areas.map(manifestPath)).size).toBe(3);
    expect(APP_AREAS.parents.start).toBe('/parent');
    expect(appName('Novahill', 'parents')).toBe('Novahill Parents');
    expect(isAppArea('parents')).toBe(true);
    expect(isAppArea('toString')).toBe(false);
  });

  it('can be asked for on WhatsApp', () => {
    for (const text of ['app', 'How do I install the app', 'download', 'is there a mobile app?']) {
      expect(detectIntent(text)).toBe('app');
    }
    // "Apply" and "application" are not the app.
    expect(detectIntent('apply')).toBe('apply');
    expect(detectIntent('application form')).toBe('apply');
  });
});
