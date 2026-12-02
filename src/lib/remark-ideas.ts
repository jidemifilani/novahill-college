/**
 * Ready-made report-card remarks, by how the term went. A starting point that
 * the teacher picks and edits, never written for them: each names no one and
 * says nothing a teacher has not chosen to say.
 */

type Band = { min: number; teacher: string[]; principal: string[] };

const BANDS: Band[] = [
  {
    min: 75,
    teacher: [
      'An excellent term. Keep up this high standard.',
      'Outstanding work in almost every subject. Well done.',
      'Hardworking and consistent. A joy to teach.',
    ],
    principal: ['An excellent result. Congratulations.', 'Outstanding. Keep aiming high.'],
  },
  {
    min: 60,
    teacher: [
      'A very good term. A little more effort will bring the top grades.',
      'Works well and takes part in class. Keep it up.',
      'Good, steady progress in most subjects.',
    ],
    principal: ['A very good result. Keep it up.', 'Good work. The top grades are within reach.'],
  },
  {
    min: 50,
    teacher: [
      'A fair term. More regular study at home will lift these results.',
      'Capable of more. Please give extra time to the weaker subjects.',
      'Improving. Ask questions in class whenever something is not clear.',
    ],
    principal: [
      'A fair result. Work harder next term.',
      'You can do better. Plan your study time.',
    ],
  },
  {
    min: 40,
    teacher: [
      'Needs to put in much more effort, especially in the weaker subjects.',
      'Please attend the extra lessons and complete every assignment.',
      'Finds some subjects hard. Daily reading at home will help.',
    ],
    principal: [
      'A weak result. More effort is needed next term.',
      'Please make use of the extra lessons.',
    ],
  },
  {
    min: 0,
    teacher: [
      'A difficult term. Please come and see me so that we can plan the next one together.',
      'Needs close support at home and in school to catch up.',
      'Please attend every extra lesson next term.',
    ],
    principal: [
      'A poor result. Parents are invited to see the school.',
      'Extra support will be arranged next term.',
    ],
  },
];

/** Ideas for a student with this average; none until there is one. */
export const remarkIdeas = (average: number | null, who: 'teacher' | 'principal'): string[] =>
  average === null ? [] : (BANDS.find((band) => average >= band.min)?.[who] ?? []);
