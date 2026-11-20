import { describe, expect, it } from 'vitest';

import { averageOf, computeResult, gradeFor, isValidComponentScore, ordinal } from '@/lib/grading';

describe('WAEC grade bands', () => {
  it.each([
    [100, 'A1'],
    [75, 'A1'],
    [74, 'B2'],
    [70, 'B2'],
    [69, 'B3'],
    [64, 'C4'],
    [59, 'C5'],
    [50, 'C6'],
    [49, 'D7'],
    [44, 'E8'],
    [40, 'E8'],
    [39, 'F9'],
    [0, 'F9'],
  ])('a total of %i is %s', (total, grade) => {
    expect(gradeFor(total).grade).toBe(grade);
  });

  it('marks C6 and better as credits, F9 as a fail', () => {
    expect(gradeFor(50).credit).toBe(true);
    expect(gradeFor(49).credit).toBe(false);
    expect(gradeFor(39).pass).toBe(false);
  });
});

describe('computeResult', () => {
  it('adds the two tests and the exam', () => {
    expect(computeResult({ ca1: 15, ca2: 18, exam: 45 })).toEqual({ total: 78, grade: 'A1' });
  });

  it('refuses to total an incomplete row rather than reporting a misleadingly low score', () => {
    expect(computeResult({ ca1: 15, ca2: 18, exam: null })).toEqual({ total: null, grade: null });
  });

  it('treats zero as a real score, not a missing one', () => {
    expect(computeResult({ ca1: 0, ca2: 0, exam: 0 })).toEqual({ total: 0, grade: 'F9' });
  });
});

describe('component limits', () => {
  it('accepts whole numbers within each maximum and blank cells', () => {
    expect(isValidComponentScore('ca1', 20)).toBe(true);
    expect(isValidComponentScore('exam', 60)).toBe(true);
    expect(isValidComponentScore('exam', null)).toBe(true);
  });

  it('rejects values above the maximum, negatives and decimals', () => {
    expect(isValidComponentScore('ca1', 21)).toBe(false);
    expect(isValidComponentScore('exam', 61)).toBe(false);
    expect(isValidComponentScore('ca2', -1)).toBe(false);
    expect(isValidComponentScore('ca2', 12.5)).toBe(false);
  });
});

describe('averages and positions', () => {
  it('averages only the totals that exist, to one decimal place', () => {
    expect(averageOf([70, null, 81])).toBe(75.5);
    expect(averageOf([null, null])).toBeNull();
  });

  it('writes ordinals the way report cards do', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
    ]);
  });
});
