import 'server-only';

import { NotFoundError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { examResultSchema, testimonialSchema } from '@/lib/validation/website';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * What parents look for before choosing a school: honest exam results year by
 * year (recommendation 48) and words from real families, shared with their
 * consent (recommendation 49).
 */

// ── Testimonials ────────────────────────────────────────────────────────────

export const listPublishedTestimonials = async (take = 6) =>
  db.testimonial.findMany({
    where: { isPublished: true, consentConfirmed: true, deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    take,
  });

export const listTestimonials = async (actor: ServiceActor) => {
  assertCan(actor, 'testimonial.manage');
  return db.testimonial.findMany({
    where: { deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
};

export const saveTestimonial = async (actor: ServiceActor, id: string | null, input: unknown) => {
  assertCan(actor, 'testimonial.manage');
  const data = parseWith(testimonialSchema, input);
  return db.$transaction(async (tx) => {
    if (id) {
      const existing = await tx.testimonial.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new NotFoundError('Testimonial');
    }
    const row = id
      ? await tx.testimonial.update({ where: { id }, data })
      : await tx.testimonial.create({ data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: id ? 'UPDATE' : 'CREATE',
        entityType: 'Testimonial',
        entityId: row.id,
        entityLabel: row.name,
        after: { isPublished: row.isPublished },
        ...auditContextFor(actor),
      },
      tx,
    );
    return row;
  });
};

export const deleteTestimonial = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'testimonial.manage');
  const row = await db.testimonial.findFirst({ where: { id, deletedAt: null } });
  if (!row) throw new NotFoundError('Testimonial');
  await db.testimonial.update({ where: { id }, data: { deletedAt: new Date(), isPublished: false } });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'DELETE',
    entityType: 'Testimonial',
    entityId: id,
    entityLabel: row.name,
    ...auditContextFor(actor),
  });
};

// ── Exam results ────────────────────────────────────────────────────────────

export const listPublishedExamResults = async () =>
  db.examResultSummary.findMany({
    where: { isPublished: true },
    orderBy: [{ year: 'desc' }, { exam: 'asc' }],
  });

export const listExamResults = async (actor: ServiceActor) => {
  assertCan(actor, 'exam_result.manage');
  return db.examResultSummary.findMany({ orderBy: [{ year: 'desc' }, { exam: 'asc' }] });
};

/** One row per exam per year: saving the same year and exam updates it. */
export const saveExamResult = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'exam_result.manage');
  const data = parseWith(examResultSchema, input);
  return db.$transaction(async (tx) => {
    const row = await tx.examResultSummary.upsert({
      where: { year_exam: { year: data.year, exam: data.exam } },
      create: { ...data, note: data.note ?? null },
      update: { ...data, note: data.note ?? null },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'ExamResult',
        entityId: row.id,
        entityLabel: `${data.exam} ${data.year}`,
        after: { candidates: data.candidates, fiveCreditsWithCore: data.fiveCreditsWithCore },
        ...auditContextFor(actor),
      },
      tx,
    );
    return row;
  });
};

export const deleteExamResult = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'exam_result.manage');
  const row = await db.examResultSummary.findUnique({ where: { id } });
  if (!row) throw new NotFoundError('Exam result');
  await db.examResultSummary.delete({ where: { id } });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'DELETE',
    entityType: 'ExamResult',
    entityId: id,
    entityLabel: `${row.exam} ${row.year}`,
    ...auditContextFor(actor),
  });
};
