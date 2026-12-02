import 'server-only';

import { db } from '@/lib/db';

import { listAssignments } from './academic-service';

export type SheetProgress = {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  students: number;
  /** Students with a score for each part, and with all three. */
  ca1: number;
  ca2: number;
  exam: number;
  complete: number;
  published: boolean;
};

/**
 * The score sheets one teacher is responsible for this term and how far each
 * has got, in two counting queries however many sheets there are. Sheets that
 * still need scores come first.
 */
export const scoreProgressFor = async (
  userId: string,
  termId: string,
): Promise<SheetProgress[]> => {
  const assignments = await listAssignments({ userId });
  if (assignments.length === 0) return [];
  const classIds = [...new Set(assignments.map((item) => item.class.id))];
  const subjectIds = [...new Set(assignments.map((item) => item.subject.id))];
  const [students, entered, published] = await Promise.all([
    db.student.groupBy({
      by: ['classId'],
      where: { classId: { in: classIds }, deletedAt: null, status: 'ACTIVE' },
      _count: { _all: true },
    }),
    db.scoreEntry.groupBy({
      by: ['classId', 'subjectId'],
      where: {
        termId,
        classId: { in: classIds },
        subjectId: { in: subjectIds },
        // Only students still in the class: the sheet lists nobody else.
        student: { deletedAt: null, status: 'ACTIVE', classId: { in: classIds } },
      },
      _count: { ca1: true, ca2: true, exam: true, total: true },
    }),
    db.resultPublication.findMany({
      where: { termId, classId: { in: classIds } },
      select: { classId: true },
    }),
  ]);
  const size = new Map(students.map((row) => [row.classId, row._count._all]));
  const counts = new Map(entered.map((row) => [`${row.classId}:${row.subjectId}`, row._count]));
  const locked = new Set(published.map((row) => row.classId));

  const rows = assignments.map((item): SheetProgress => {
    const total = size.get(item.class.id) ?? 0;
    const count = counts.get(`${item.class.id}:${item.subject.id}`);
    const capped = (value: number | undefined) => Math.min(value ?? 0, total);
    return {
      classId: item.class.id,
      className: item.class.name,
      subjectId: item.subject.id,
      subjectName: item.subject.name,
      students: total,
      ca1: capped(count?.ca1),
      ca2: capped(count?.ca2),
      exam: capped(count?.exam),
      complete: capped(count?.total),
      published: locked.has(item.class.id),
    };
  });
  const rank = (row: SheetProgress) => (row.published ? 2 : row.complete >= row.students ? 1 : 0);
  return rows.sort((a, b) => rank(a) - rank(b));
};

/** What to do next on a sheet, in words: "Exam: 12 to go". */
export const nextStep = (row: SheetProgress): string => {
  if (row.published) return 'Published and locked';
  if (row.students === 0) return 'No students in this class yet';
  if (row.complete >= row.students) return 'All scores are in';
  const parts = [
    ['Test 1', row.ca1],
    ['Test 2', row.ca2],
    ['Exam', row.exam],
  ] as const;
  const open = parts.find(([, count]) => count < row.students);
  return open ? `${open[0]}: ${row.students - open[1]} to go` : 'Check the scores';
};
