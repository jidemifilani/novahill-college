import 'server-only';

import { z } from 'zod';

import {
  ConflictError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { CLASS_LEVEL_LABEL } from '@/lib/labels';
import { assertCan } from '@/lib/rbac/guard';
import type { ClassLevel, StudentStatus } from '@/generated/prisma/enums';
import type { Prisma } from '@/generated/prisma/client';

import { getCurrentTerm } from './academic-service';
import { syncAllClassHistory } from './class-history-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * End-of-session promotion (recommendation 34). Every class moves up at
 * once: JSS 1 Gold to JSS 2 Gold, and so on; SSS 3 graduates. Staff can hold
 * any student back. Each run is recorded move by move, so the most recent
 * one can be undone if it was a mistake.
 */

const NEXT_LEVEL: Record<ClassLevel, ClassLevel | null> = {
  JSS1: 'JSS2',
  JSS2: 'JSS3',
  JSS3: 'SSS1',
  SSS1: 'SSS2',
  SSS2: 'SSS3',
  SSS3: null,
};

export type Move = {
  studentId: string;
  fromClassId: string;
  toClassId: string | null;
  fromStatus: StudentStatus;
  toStatus: StudentStatus;
};

export const previewPromotion = async (actor: ServiceActor) => {
  assertCan(actor, 'student.promote');
  const [classes, term, lastBatch] = await Promise.all([
    db.schoolClass.findMany({
      orderBy: [{ level: 'asc' }, { arm: 'asc' }],
      include: {
        students: {
          where: { deletedAt: null, status: 'ACTIVE' },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
          select: { id: true, firstName: true, lastName: true, admissionNumber: true },
        },
      },
    }),
    getCurrentTerm(),
    db.promotionBatch.findFirst({ where: { revertedAt: null }, orderBy: { createdAt: 'desc' } }),
  ]);
  const rows = classes.map((schoolClass) => {
    const nextLevel = NEXT_LEVEL[schoolClass.level];
    const options = nextLevel ? classes.filter((candidate) => candidate.level === nextLevel) : [];
    const sameArm = options.filter((candidate) => candidate.arm === schoolClass.arm);
    const sameStream = sameArm.filter((candidate) => candidate.stream === schoolClass.stream);
    const suggestion = nextLevel
      ? (sameStream[0]?.id ?? (sameArm.length === 1 ? sameArm[0]!.id : null))
      : 'GRADUATE';
    return {
      classId: schoolClass.id,
      className: schoolClass.name,
      level: schoolClass.level,
      nextLevelLabel: nextLevel ? CLASS_LEVEL_LABEL[nextLevel] : null,
      students: schoolClass.students.map((student) => ({
        id: student.id,
        name: `${student.lastName}, ${student.firstName}`,
        admissionNumber: student.admissionNumber,
      })),
      suggestion,
      options: options.map((option) => ({ id: option.id, name: option.name })),
    };
  });
  return {
    label: term ? `End of ${term.session.name}` : 'End of session',
    classes: rows,
    lastBatch: lastBatch
      ? {
          id: lastBatch.id,
          label: lastBatch.label,
          createdAt: lastBatch.createdAt,
          moves: (lastBatch.moves as Move[]).length,
        }
      : null,
  };
};

const runSchema = z.object({
  label: z.string().trim().min(3).max(80),
  mappings: z
    .array(
      z.object({
        classId: z.uuid(),
        target: z.union([z.uuid(), z.literal('GRADUATE'), z.literal('STAY')]),
      }),
    )
    .min(1)
    .max(200),
  repeaters: z.array(z.uuid()).max(2000).default([]),
});

export const runPromotion = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'student.promote');
  const data = parseWith(runSchema, input);
  const repeaters = new Set(data.repeaters);

  const outcome = await db.$transaction(
    async (tx) => {
      const duplicate = await tx.promotionBatch.findFirst({
        where: { label: data.label, revertedAt: null },
      });
      if (duplicate) {
        throw new ConflictError(
          `"${data.label}" has already been run. Undo it first if you need to run it again.`,
        );
      }
      const classIds = new Set(
        (await tx.schoolClass.findMany({ select: { id: true } })).map((c) => c.id),
      );
      for (const mapping of data.mappings) {
        if (
          !classIds.has(mapping.classId) ||
          (mapping.target.length === 36 && !classIds.has(mapping.target))
        ) {
          throw new ValidationError([
            { path: 'mappings', message: 'One of the classes no longer exists.' },
          ]);
        }
        if (mapping.target === mapping.classId) {
          throw new ValidationError([
            { path: 'mappings', message: 'A class cannot be promoted into itself; choose "Stay".' },
          ]);
        }
      }

      // Take every student's place before moving anyone, so JSS 1 moving into
      // JSS 2 does not sweep those children on into JSS 3.
      const students = await tx.student.findMany({
        where: {
          deletedAt: null,
          status: 'ACTIVE',
          classId: { in: data.mappings.map((mapping) => mapping.classId) },
        },
        select: { id: true, classId: true, status: true },
      });
      const targetFor = new Map(data.mappings.map((mapping) => [mapping.classId, mapping.target]));

      const moves: Move[] = [];
      for (const student of students) {
        const target = targetFor.get(student.classId ?? '');
        if (!student.classId || !target || target === 'STAY' || repeaters.has(student.id)) continue;
        const move: Move =
          target === 'GRADUATE'
            ? {
                studentId: student.id,
                fromClassId: student.classId,
                toClassId: null,
                fromStatus: student.status,
                toStatus: 'GRADUATED',
              }
            : {
                studentId: student.id,
                fromClassId: student.classId,
                toClassId: target,
                fromStatus: student.status,
                toStatus: student.status,
              };
        moves.push(move);
      }
      if (moves.length === 0)
        throw new PreconditionFailedError('Nothing would move. Check the class choices.');

      for (const move of moves) {
        await tx.student.update({
          where: { id: move.studentId },
          data: { classId: move.toClassId, status: move.toStatus },
        });
      }
      const batch = await tx.promotionBatch.create({
        data: {
          label: data.label,
          moves: moves as unknown as Prisma.InputJsonValue,
          createdById: actor.id,
        },
      });
      const graduated = moves.filter((move) => move.toStatus === 'GRADUATED').length;
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'PROMOTED',
          entityType: 'PromotionBatch',
          entityId: batch.id,
          entityLabel: data.label,
          after: { promoted: moves.length - graduated, graduated, heldBack: repeaters.size },
          ...auditContextFor(actor),
        },
        tx,
      );
      return {
        batchId: batch.id,
        promoted: moves.length - graduated,
        graduated,
        heldBack: repeaters.size,
      };
    },
    { timeout: 60_000 },
  );
  // The class record follows the move (the session just ended keeps its class from the scores).
  await syncAllClassHistory();
  return outcome;
};

/** Undoes the most recent promotion, for students nobody has moved since. */
export const revertPromotion = async (actor: ServiceActor, batchId: string) => {
  assertCan(actor, 'student.promote');
  const outcome = await db.$transaction(
    async (tx) => {
      const latest = await tx.promotionBatch.findFirst({
        where: { revertedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (!latest) throw new NotFoundError('Promotion');
      if (latest.id !== batchId) {
        throw new PreconditionFailedError('Only the most recent promotion can be undone.');
      }
      let restored = 0;
      let skipped = 0;
      for (const move of latest.moves as Move[]) {
        const result = await tx.student.updateMany({
          where: { id: move.studentId, classId: move.toClassId, status: move.toStatus },
          data: { classId: move.fromClassId, status: move.fromStatus },
        });
        if (result.count === 1) restored += 1;
        else skipped += 1;
      }
      await tx.promotionBatch.update({
        where: { id: latest.id },
        data: { revertedAt: new Date(), revertedById: actor.id },
      });
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'PROMOTION_REVERTED',
          entityType: 'PromotionBatch',
          entityId: latest.id,
          entityLabel: latest.label,
          after: { restored, skipped },
          ...auditContextFor(actor),
        },
        tx,
      );
      return { restored, skipped };
    },
    { timeout: 60_000 },
  );
  await syncAllClassHistory();
  return outcome;
};
