import type { PrismaClient } from '../generated/prisma/client';
import type { StudentStatus } from '../generated/prisma/enums';

type Client = PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/**
 * Which class every student was in, session by session: the permanent record
 * that answers "what class was she in, in 2027/2028?" long after classes have
 * been renamed or promoted.
 *
 * The evidence, strongest first:
 *  1. scores: the class a student sat a session's latest term in (score
 *     entries keep the class they were entered for);
 *  2. for the current session only, the class the student is placed in now.
 *
 * Re-running is safe and cheap: only missing or changed rows are written. It
 * runs when a student is added or moved, after a promotion, and every night.
 */

type Wanted = { classId: string | null; classLabel: string; status: StudentStatus };

const keyOf = (studentId: string, sessionId: string) => `${studentId}:${sessionId}`;

const currentSessionId = async (client: Client) =>
  (
    (await client.term.findFirst({ where: { isCurrent: true }, select: { sessionId: true } })) ??
    (await client.term.findFirst({ orderBy: { startsOn: 'desc' }, select: { sessionId: true } }))
  )?.sessionId ?? null;

/** No server-only imports, so the seed script can run it too. */
export const syncClassHistory = async (client: Client, studentIds?: string[]) => {
  const scope = studentIds ? { studentId: { in: studentIds } } : {};
  const [sessionId, scored, students, existing] = await Promise.all([
    currentSessionId(client),
    client.scoreEntry.findMany({
      where: scope,
      distinct: ['studentId', 'termId', 'classId'],
      select: {
        studentId: true,
        classId: true,
        class: { select: { name: true } },
        term: { select: { sessionId: true, startsOn: true } },
      },
    }),
    client.student.findMany({
      where: studentIds ? { id: { in: studentIds } } : {},
      select: { id: true, classId: true, status: true, class: { select: { name: true } } },
    }),
    client.studentClassHistory.findMany({
      where: scope,
      select: {
        id: true,
        studentId: true,
        sessionId: true,
        classId: true,
        classLabel: true,
        status: true,
      },
    }),
  ]);

  const statusOf = new Map(students.map((student) => [student.id, student.status]));
  const before = new Map(existing.map((row) => [keyOf(row.studentId, row.sessionId), row]));
  const wanted = new Map<string, Wanted & { studentId: string; sessionId: string }>();

  // 2. The current session, from today's placement (scores below win if present).
  if (sessionId) {
    for (const student of students) {
      if (!student.classId || !student.class) continue;
      wanted.set(keyOf(student.id, sessionId), {
        studentId: student.id,
        sessionId,
        classId: student.classId,
        classLabel: student.class.name,
        status: student.status,
      });
    }
  }

  // 1. Scores: the class of the latest term the student sat in each session.
  const latest = new Map<string, (typeof scored)[number]>();
  for (const entry of scored) {
    const key = keyOf(entry.studentId, entry.term.sessionId);
    const seen = latest.get(key);
    if (!seen || entry.term.startsOn > seen.term.startsOn) latest.set(key, entry);
  }
  for (const [key, entry] of latest) {
    const isCurrent = entry.term.sessionId === sessionId;
    wanted.set(key, {
      studentId: entry.studentId,
      sessionId: entry.term.sessionId,
      classId: entry.classId,
      classLabel: entry.class.name,
      status: isCurrent
        ? (statusOf.get(entry.studentId) ?? 'ACTIVE')
        : (before.get(key)?.status ?? 'ACTIVE'),
    });
  }

  const created: (Wanted & { studentId: string; sessionId: string })[] = [];
  let updated = 0;
  for (const [key, row] of wanted) {
    const old = before.get(key);
    if (!old) {
      created.push(row);
      continue;
    }
    if (
      old.classId !== row.classId ||
      old.classLabel !== row.classLabel ||
      old.status !== row.status
    ) {
      await client.studentClassHistory.update({
        where: { id: old.id },
        data: { classId: row.classId, classLabel: row.classLabel, status: row.status },
      });
      updated += 1;
    }
  }
  if (created.length > 0) {
    await client.studentClassHistory.createMany({ data: created, skipDuplicates: true });
  }
  return { created: created.length, updated };
};
