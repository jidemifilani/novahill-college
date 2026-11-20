/**
 * Score rules shared by the score sheet (live preview), the API (enforcement)
 * and the report card, so the three can never disagree.
 *
 * Continuous assessment: two tests of 20 marks. Examination: 60 marks. Grades
 * follow the WAEC nine-point scale used across Nigerian secondary schools.
 */

export const SCORE_LIMITS = { ca1: 20, ca2: 20, exam: 60 } as const;
export type ScoreComponent = keyof typeof SCORE_LIMITS;

export type GradeBand = {
  grade: string;
  min: number;
  remark: string;
  /** Pass at credit level or better, which most admissions require. */
  credit: boolean;
  pass: boolean;
};

export const GRADE_SCALE: readonly GradeBand[] = [
  { grade: 'A1', min: 75, remark: 'Excellent', credit: true, pass: true },
  { grade: 'B2', min: 70, remark: 'Very good', credit: true, pass: true },
  { grade: 'B3', min: 65, remark: 'Good', credit: true, pass: true },
  { grade: 'C4', min: 60, remark: 'Credit', credit: true, pass: true },
  { grade: 'C5', min: 55, remark: 'Credit', credit: true, pass: true },
  { grade: 'C6', min: 50, remark: 'Credit', credit: true, pass: true },
  { grade: 'D7', min: 45, remark: 'Pass', credit: false, pass: true },
  { grade: 'E8', min: 40, remark: 'Pass', credit: false, pass: true },
  { grade: 'F9', min: 0, remark: 'Fail', credit: false, pass: false },
];

export const gradeFor = (total: number): GradeBand => {
  const band = GRADE_SCALE.find((entry) => total >= entry.min);
  // The last band has min 0, so a band is always found for total >= 0.
  return band ?? (GRADE_SCALE[GRADE_SCALE.length - 1] as GradeBand);
};

export type ScoreInput = { ca1: number | null; ca2: number | null; exam: number | null };

/**
 * The total is only computed once every component has a value. A sheet with
 * a missing exam score must show "incomplete", not a misleading low total.
 */
export const computeResult = (
  scores: ScoreInput,
): { total: number | null; grade: string | null } => {
  if (scores.ca1 === null || scores.ca2 === null || scores.exam === null) {
    return { total: null, grade: null };
  }
  const total = scores.ca1 + scores.ca2 + scores.exam;
  return { total, grade: gradeFor(total).grade };
};

export const isValidComponentScore = (component: ScoreComponent, value: number | null): boolean =>
  value === null || (Number.isInteger(value) && value >= 0 && value <= SCORE_LIMITS[component]);

/** Average of the totals that exist, to one decimal place. */
export const averageOf = (totals: readonly (number | null)[]): number | null => {
  const present = totals.filter((value): value is number => value !== null);
  if (present.length === 0) return null;
  return Math.round((present.reduce((sum, value) => sum + value, 0) / present.length) * 10) / 10;
};

/** Ordinal for class positions: 1st, 2nd, 3rd, 11th, 22nd ... */
export const ordinal = (position: number): string => {
  const mod100 = position % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${position}th`;
  switch (position % 10) {
    case 1:
      return `${position}st`;
    case 2:
      return `${position}nd`;
    case 3:
      return `${position}rd`;
    default:
      return `${position}th`;
  }
};
