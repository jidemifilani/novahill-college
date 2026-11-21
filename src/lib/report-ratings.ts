/**
 * Conduct (affective) and skills (psychomotor) ratings on Nigerian report
 * cards, on the usual 1 to 5 scale. Shared by the staff form, the report card
 * and validation, so the three can never disagree.
 */

export const AFFECTIVE_TRAITS = [
  ['punctuality', 'Punctuality'],
  ['neatness', 'Neatness'],
  ['politeness', 'Politeness'],
  ['honesty', 'Honesty'],
  ['teamwork', 'Relationship with others'],
  ['leadership', 'Leadership'],
] as const;

export const PSYCHOMOTOR_SKILLS = [
  ['handwriting', 'Handwriting'],
  ['sports', 'Games and sports'],
  ['creativity', 'Crafts and creativity'],
  ['fluency', 'Verbal fluency'],
] as const;

export const RATING_KEYS = [...AFFECTIVE_TRAITS, ...PSYCHOMOTOR_SKILLS].map(([key]) => key);

export type RatingKey = (typeof RATING_KEYS)[number];

export const RATING_LABEL: Record<number, string> = {
  5: 'Excellent',
  4: 'Very good',
  3: 'Good',
  2: 'Fair',
  1: 'Needs attention',
};
