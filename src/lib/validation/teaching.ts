import { z } from 'zod';

import { isoDate, localDateTime, optionalText, requiredText, uuid } from './common';
import { CLASS_LEVEL_VALUES } from './values';

/** Homework and lesson notes, shared by the staff forms and the services. */

export const homeworkSchema = z.object({
  classId: uuid,
  subjectId: uuid,
  title: requiredText('a title', 160, 3),
  instructions: requiredText('the instructions', 4000, 5),
  dueAt: localDateTime('the due date'),
});

export const lessonNoteSchema = z.object({
  subjectId: uuid,
  classLevel: z.enum(CLASS_LEVEL_VALUES, 'Choose a class level.'),
  weekStarting: isoDate('the week'),
  topic: requiredText('the topic', 200, 3),
  objectives: requiredText('the objectives', 2000, 10),
  content: requiredText('the lesson content', 20_000, 20),
  resources: optionalText(1000),
});

export const lessonNoteReviewSchema = z
  .object({
    decision: z.enum(['APPROVED', 'RETURNED']),
    comment: optionalText(1000),
  })
  .refine((value) => value.decision === 'APPROVED' || Boolean(value.comment), {
    path: ['comment'],
    message: 'Say what needs changing before returning the note.',
  });

export type HomeworkInput = z.input<typeof homeworkSchema>;
export type HomeworkOutput = z.output<typeof homeworkSchema>;
export type LessonNoteInput = z.input<typeof lessonNoteSchema>;
export type LessonNoteOutput = z.output<typeof lessonNoteSchema>;
