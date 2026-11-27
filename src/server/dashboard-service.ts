import 'server-only';

import { db } from '@/lib/db';
import { assertCan, can } from '@/lib/rbac/guard';

import { getCurrentTerm } from './academic-service';
import type { ServiceActor } from './types';

/**
 * Dashboard figures. Each block is only computed when the viewer may see it,
 * so a teacher's dashboard does not leak admissions numbers.
 */

const MONTHS = 6;

const monthKey = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

export const getDashboard = async (actor: ServiceActor) => {
  assertCan(actor, 'dashboard.view');
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1));
  const term = await getCurrentTerm();

  const [admissions, messages, students, results, myAssignments] = await Promise.all([
    can(actor, 'application.read')
      ? (async () => {
          const [open, rows, byStatus, bySource] = await Promise.all([
            db.application.count({
              where: {
                deletedAt: null,
                status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'EXAM_SCHEDULED'] },
              },
            }),
            db.application.findMany({
              where: { deletedAt: null, createdAt: { gte: since } },
              select: { createdAt: true },
            }),
            db.application.groupBy({
              by: ['status'],
              where: { deletedAt: null },
              _count: { _all: true },
            }),
            // Recommendation 46: which sources bring families who actually enrol.
            db.application.groupBy({
              by: ['howHeard', 'status'],
              where: {
                createdAt: { gte: new Date(now.getTime() - 365 * 86_400_000) },
                deletedAt: null,
              },
              _count: { _all: true },
            }),
          ]);
          const funnel = new Map<string, { applied: number; offered: number; admitted: number }>();
          for (const group of bySource) {
            const source = group.howHeard?.trim() || 'Not said';
            const entry = funnel.get(source) ?? { applied: 0, offered: 0, admitted: 0 };
            entry.applied += group._count._all;
            if (group.status === 'OFFERED' || group.status === 'ADMITTED') entry.offered += group._count._all;
            if (group.status === 'ADMITTED') entry.admitted += group._count._all;
            funnel.set(source, entry);
          }
          const buckets = new Map<string, number>();
          for (let i = 0; i < MONTHS; i += 1) {
            buckets.set(
              monthKey(new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth() + i, 1))),
              0,
            );
          }
          for (const row of rows) {
            const key = monthKey(row.createdAt);
            if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
          }
          return {
            open,
            perMonth: [...buckets.entries()].map(([month, count]) => ({ month, count })),
            byStatus: byStatus.map((group) => ({ status: group.status, count: group._count._all })),
            funnel: [...funnel.entries()]
              .map(([source, counts]) => ({ source, ...counts }))
              .sort((a, b) => b.applied - a.applied),
          };
        })()
      : Promise.resolve(null),
    can(actor, 'message.read')
      ? db.contactMessage.count({ where: { deletedAt: null, status: 'NEW' } })
      : Promise.resolve(null),
    can(actor, 'student.read')
      ? Promise.all([
          db.student.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
          db.student.groupBy({
            by: ['gender'],
            where: { deletedAt: null, status: 'ACTIVE' },
            _count: { _all: true },
          }),
        ]).then(([total, byGender]) => ({
          total,
          byGender: byGender.map((g) => ({ gender: g.gender, count: g._count._all })),
        }))
      : Promise.resolve(null),
    can(actor, 'result.read') && term
      ? Promise.all([
          db.scoreEntry.count({ where: { termId: term.id, total: { not: null } } }),
          db.resultPublication.count({ where: { termId: term.id } }),
          db.schoolClass.count(),
        ]).then(([completeScores, publishedClasses, classes]) => ({
          completeScores,
          publishedClasses,
          classes,
        }))
      : Promise.resolve(null),
    db.teachingAssignment.findMany({
      where: { userId: actor.id },
      include: {
        class: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
      },
      orderBy: [{ class: { level: 'asc' } }, { subject: { name: 'asc' } }],
    }),
  ]);

  return {
    term: term ? { id: term.id, name: term.name, session: term.session.name } : null,
    admissions,
    newMessages: messages,
    students,
    results,
    myAssignments: myAssignments.map((assignment) => ({
      id: assignment.id,
      classId: assignment.class.id,
      className: assignment.class.name,
      subjectId: assignment.subject.id,
      subjectName: assignment.subject.name,
    })),
  };
};
