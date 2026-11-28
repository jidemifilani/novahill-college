import 'server-only';

import { db, type DbClient } from '@/lib/db';
import { syncClassHistory } from '@/lib/class-history';

/** One student's history, after they are added, moved or change status. */
export const syncStudentHistory = (client: DbClient, studentId: string) =>
  syncClassHistory(client, [studentId]);

/** Every student: nightly, after a promotion, and to fill the record for older years. */
export const syncAllClassHistory = (client: DbClient = db) => syncClassHistory(client);

/** A student's classes, oldest session first. */
export const classHistoryFor = (studentId: string) =>
  db.studentClassHistory.findMany({
    where: { studentId },
    orderBy: { session: { startsOn: 'asc' } },
    select: {
      classLabel: true,
      status: true,
      session: { select: { id: true, name: true } },
    },
  });
