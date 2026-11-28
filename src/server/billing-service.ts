import 'server-only';

import { NotFoundError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { db, type DbClient } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { TERM_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { assertCan } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import {
  issueInvoicesSchema,
  manualPaymentSchema,
  remindersSchema,
  voidInvoiceSchema,
} from '@/lib/validation/billing';
import type { ClassLevel, FeeGroup, InvoiceStatus } from '@/generated/prisma/enums';

import { nextInvoiceNumber, nextReceiptNumber } from './counter';
import { notifyMany, type NotifyJob } from './notifications';
import { assertParentOf } from './parent-service';
import { grantPinForPaidFees, sendFeesPaidPin } from './result-pin-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Term invoices, balances, manual payments and reminders (recommendations
 * 23 and 24). Online payments live in payment-service.ts and land here
 * through `applyPaymentToInvoice`.
 */

const groupFor = (level: ClassLevel): FeeGroup => (level.startsWith('JSS') ? 'JUNIOR' : 'SENIOR');

export const statusFor = (totalKobo: number, paidKobo: number): InvoiceStatus =>
  paidKobo <= 0 ? 'UNPAID' : paidKobo >= totalKobo ? 'PAID' : 'PART_PAID';

// ── Issuing ─────────────────────────────────────────────────────────────────

/**
 * Builds one invoice per active student for the term from the active fee
 * schedule: per-term items every term, per-session items in the first term,
 * one-time items for students who joined this session. Students who already
 * have an invoice for the term are skipped, so issuing twice is safe.
 */
export const issueInvoices = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'invoice.issue');
  const data = parseWith(issueInvoicesSchema, input);

  const term = await db.term.findUnique({ where: { id: data.termId }, include: { session: true } });
  if (!term) throw new NotFoundError('Term');
  const [items, students, existing] = await Promise.all([
    db.feeItem.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    db.student.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        classId: data.classId ?? { not: null },
      },
      select: { id: true, classId: true, enrolledOn: true, class: { select: { level: true } } },
    }),
    db.invoice.findMany({ where: { termId: term.id }, select: { studentId: true } }),
  ]);
  if (items.length === 0) {
    throw new PreconditionFailedError('The fee schedule is empty. Add fees under Fees first.');
  }
  const already = new Set(existing.map((row) => row.studentId));
  const dueDate = new Date(`${data.dueDate}T00:00:00Z`);

  const issued = await db.$transaction(
    async (tx) => {
      let count = 0;
      for (const student of students) {
        if (already.has(student.id) || !student.class) continue;
        const group = groupFor(student.class.level);
        const newThisSession = student.enrolledOn >= term.session.startsOn;
        const lines = items.filter(
          (item) =>
            (item.group === 'ALL' || item.group === group) &&
            (item.frequency === 'PER_TERM' ||
              (item.frequency === 'PER_SESSION' && term.name === 'FIRST') ||
              (item.frequency === 'ONE_TIME' && newThisSession)),
        );
        if (lines.length === 0) continue;
        await tx.invoice.create({
          data: {
            number: await nextInvoiceNumber(tx, term.session.name),
            studentId: student.id,
            termId: term.id,
            classId: student.classId,
            totalKobo: lines.reduce((sum, item) => sum + item.amountKobo, 0),
            dueDate,
            issuedById: actor.id,
            lines: {
              create: lines.map((item, index) => ({
                feeItemId: item.id,
                label: item.label,
                amountKobo: item.amountKobo,
                sortOrder: index,
              })),
            },
          },
        });
        count += 1;
      }
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'INVOICES_ISSUED',
          entityType: 'Invoice',
          entityLabel: `${TERM_LABEL[term.name]} ${term.session.name}`,
          after: { issued: count, classId: data.classId, dueDate: data.dueDate },
          ...auditContextFor(actor),
        },
        tx,
      );
      return count;
    },
    { timeout: 60_000 },
  );
  return { issued, skipped: students.length - issued };
};

export const voidInvoice = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'invoice.issue');
  const { reason } = parseWith(voidInvoiceSchema, input);
  await db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id },
      include: { payments: { where: { status: 'SUCCESS' }, select: { id: true } } },
    });
    if (!invoice || invoice.status === 'VOID') throw new NotFoundError('Invoice');
    if (invoice.payments.length > 0) {
      throw new PreconditionFailedError(
        'Money has been paid against this invoice, so it cannot be cancelled. Record a refund with the bursary instead.',
      );
    }
    await tx.invoice.update({
      where: { id },
      data: { status: 'VOID', voidedAt: new Date(), voidReason: reason },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'VOIDED',
        entityType: 'Invoice',
        entityId: id,
        entityLabel: invoice.number,
        before: { status: invoice.status },
        after: { status: 'VOID', reason },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

// ── Reading ─────────────────────────────────────────────────────────────────

export const listInvoices = async (
  actor: ServiceActor,
  filters: { termId: string; classId?: string | null; status?: string | null },
) => {
  assertCan(actor, 'invoice.read');
  const status = ['UNPAID', 'PART_PAID', 'PAID', 'VOID'].includes(filters.status ?? '')
    ? (filters.status as InvoiceStatus)
    : undefined;
  const rows = await db.invoice.findMany({
    where: {
      termId: filters.termId,
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(status ? { status } : { status: { not: 'VOID' } }),
    },
    orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    select: {
      id: true,
      number: true,
      status: true,
      totalKobo: true,
      paidKobo: true,
      dueDate: true,
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
          class: { select: { name: true } },
        },
      },
    },
  });
  return rows.map((row) => ({ ...row, balanceKobo: Math.max(0, row.totalKobo - row.paidKobo) }));
};

export const billingSummary = async (actor: ServiceActor, termId: string) => {
  assertCan(actor, 'invoice.read');
  const rows = await db.invoice.groupBy({
    by: ['status'],
    where: { termId, status: { not: 'VOID' } },
    _sum: { totalKobo: true, paidKobo: true },
    _count: { _all: true },
  });
  const billed = rows.reduce((sum, row) => sum + (row._sum.totalKobo ?? 0), 0);
  const paid = rows.reduce((sum, row) => sum + (row._sum.paidKobo ?? 0), 0);
  const count = (status: InvoiceStatus) =>
    rows.find((row) => row.status === status)?._count._all ?? 0;
  return {
    billedKobo: billed,
    paidKobo: paid,
    outstandingKobo: Math.max(0, billed - paid),
    invoices: rows.reduce((sum, row) => sum + row._count._all, 0),
    paidInFull: count('PAID'),
    partPaid: count('PART_PAID'),
    unpaid: count('UNPAID'),
  };
};

const invoiceDetailInclude = {
  lines: { orderBy: { sortOrder: 'asc' as const } },
  payments: { orderBy: { createdAt: 'desc' as const } },
  term: { include: { session: { select: { name: true } } } },
  student: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNumber: true,
      class: { select: { name: true } },
    },
  },
};

export const getInvoice = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'invoice.read');
  const invoice = await db.invoice.findUnique({ where: { id }, include: invoiceDetailInclude });
  if (!invoice) throw new NotFoundError('Invoice');
  return invoice;
};

/** A linked child's invoices and payments, for the parent portal. */
export const listInvoicesForParent = async (guardian: CurrentGuardian, studentId: string) => {
  assertParentOf(guardian, studentId);
  return db.invoice.findMany({
    where: { studentId, status: { not: 'VOID' } },
    orderBy: { createdAt: 'desc' },
    include: invoiceDetailInclude,
  });
};

/** Outstanding balance per child, for the parent home page. */
export const balancesForStudents = async (studentIds: string[]) => {
  if (studentIds.length === 0) return new Map<string, number>();
  const rows = await db.invoice.groupBy({
    by: ['studentId'],
    where: { studentId: { in: studentIds }, status: { in: ['UNPAID', 'PART_PAID'] } },
    _sum: { totalKobo: true, paidKobo: true },
  });
  return new Map(
    rows.map((row) => [row.studentId, (row._sum.totalKobo ?? 0) - (row._sum.paidKobo ?? 0)]),
  );
};

// ── Applying money ──────────────────────────────────────────────────────────

/** Adds a confirmed payment to its invoice inside the caller's transaction. */
export const applyPaymentToInvoice = async (
  tx: DbClient,
  invoiceId: string,
  amountKobo: number,
) => {
  const invoice = await tx.invoice.update({
    where: { id: invoiceId },
    data: { paidKobo: { increment: amountKobo } },
    select: { totalKobo: true, paidKobo: true, studentId: true, termId: true, number: true },
  });
  const status = statusFor(invoice.totalKobo, invoice.paidKobo);
  await tx.invoice.update({ where: { id: invoiceId }, data: { status } });
  // Paid in full: a free result PIN, when the school gives them with fees.
  const freePin =
    status === 'PAID' && invoice.paidKobo - amountKobo < invoice.totalKobo
      ? await grantPinForPaidFees(tx, invoice)
      : null;
  return { status, freePin };
};

export const recordManualPayment = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'payment.record');
  const data = parseWith(manualPaymentSchema, input);
  const amountKobo = Math.round(data.amountNaira * 100);

  const payment = await db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: data.invoiceId },
      include: {
        term: { include: { session: true } },
        student: {
          select: { firstName: true, lastName: true, guardianName: true, guardianEmail: true },
        },
      },
    });
    if (!invoice || invoice.status === 'VOID') throw new NotFoundError('Invoice');
    const balance = invoice.totalKobo - invoice.paidKobo;
    if (amountKobo > balance) {
      throw new ValidationError([
        {
          path: 'amountNaira',
          message: `That is more than the balance of ${formatNaira(balance)}.`,
        },
      ]);
    }
    const created = await tx.payment.create({
      data: {
        reference: `MAN-${crypto.randomUUID()}`,
        receiptNumber: await nextReceiptNumber(tx, invoice.term.session.name),
        purpose: 'SCHOOL_FEES',
        method: data.method,
        status: 'SUCCESS',
        amountKobo,
        invoiceId: invoice.id,
        payerName: invoice.student.guardianName,
        payerEmail: invoice.student.guardianEmail,
        providerReference: data.providerReference ?? null,
        paidAt: new Date(`${data.paidOn}T12:00:00+01:00`),
        recordedById: actor.id,
        note: data.note ?? null,
      },
    });
    const { freePin } = await applyPaymentToInvoice(tx, invoice.id, amountKobo);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PAYMENT_RECORDED',
        entityType: 'Payment',
        entityId: created.id,
        entityLabel: `${created.receiptNumber} ${invoice.number}`,
        after: {
          amount: formatNaira(amountKobo),
          method: data.method,
          reference: data.providerReference ?? null,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { created, freePin };
  });
  if (payment.freePin) await sendFeesPaidPin(payment.freePin);
  return payment.created;
};

// ── Receipts ────────────────────────────────────────────────────────────────

export const getReceiptByNumber = async (receiptNumber: string) =>
  db.payment.findUnique({
    where: { receiptNumber },
    include: {
      invoice: {
        include: {
          term: { include: { session: { select: { name: true } } } },
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
              class: { select: { name: true } },
            },
          },
        },
      },
      application: { select: { id: true, reference: true, firstName: true, lastName: true } },
      student: { select: { firstName: true, lastName: true, admissionNumber: true } },
      term: { select: { name: true, session: { select: { name: true } } } },
      resultPin: { select: { serial: true } },
    },
  });

export const PURPOSE_LABEL = {
  SCHOOL_FEES: 'School fees',
  APPLICATION_FEE: 'Application fee',
  ACCEPTANCE_FEE: 'Acceptance fee',
  RESULT_PIN: 'Result PIN',
} as const;

export const METHOD_LABEL = {
  ONLINE: 'Online (card, transfer or USSD)',
  BANK_TRANSFER: 'Bank transfer',
  CASH: 'Cash',
  POS: 'POS',
} as const;

// ── Reminders ───────────────────────────────────────────────────────────────

export const sendFeeReminders = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'invoice.issue');
  const data = parseWith(remindersSchema, input);
  const invoices = await db.invoice.findMany({
    where: {
      termId: data.termId,
      status: { in: ['UNPAID', 'PART_PAID'] },
      ...(data.classId ? { classId: data.classId } : {}),
    },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          guardianName: true,
          guardianPhone: true,
          guardianEmail: true,
          guardians: {
            where: { guardian: { deletedAt: null } },
            select: {
              guardian: {
                select: { firstName: true, email: true, phone: true, preferredChannel: true },
              },
            },
          },
        },
      },
    },
  });
  const base = serverEnv.APP_URL.replace(/\/$/, '');
  const jobs = invoices.flatMap((invoice): NotifyJob[] => {
    const student = invoice.student;
    const params = {
      student: `${student.firstName} ${student.lastName}`,
      balance: formatNaira(invoice.totalKobo - invoice.paidKobo),
      due: formatDate(invoice.dueDate),
      url: `${base}/parent/children/${student.id}/fees`,
    };
    const subject = { type: 'Invoice', id: invoice.id };
    const linked = student.guardians.map((entry) => entry.guardian);
    if (linked.length > 0) {
      return linked.map((guardian) => ({
        recipient: {
          name: guardian.firstName,
          email: guardian.email,
          phone: guardian.phone,
          preferred: guardian.preferredChannel,
        },
        params: { ...params, guardian: guardian.firstName },
        subject,
      }));
    }
    return [
      {
        recipient: {
          name: student.guardianName,
          email: student.guardianEmail,
          phone: student.guardianPhone,
        },
        params: { ...params, guardian: student.guardianName, url: `${base}/parent/login` },
        subject,
      },
    ];
  });
  const sent = await notifyMany(jobs, 'fee_reminder');
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'REMINDERS_SENT',
    entityType: 'Invoice',
    entityLabel: `${invoices.length} invoice(s) with a balance`,
    after: { invoices: invoices.length, families: sent, classId: data.classId },
    ...auditContextFor(actor),
  });
  return { invoices: invoices.length, families: sent };
};
