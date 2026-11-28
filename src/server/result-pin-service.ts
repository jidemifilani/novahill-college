import 'server-only';

import { randomInt } from 'node:crypto';

import { cache } from 'react';

import { NotFoundError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { keyedHash, openSecret, sealSecret } from '@/lib/auth/secret-box';
import { db, type DbClient } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { TERM_LABEL } from '@/lib/labels';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { ClientInfo } from '@/lib/request';
import {
  formatPin,
  feesPaidPinsSchema,
  issueResultPinSchema,
  resultCheckSchema,
  resultPinSettingsSchema,
  revokeResultPinSchema,
  type ResultPinSettings,
} from '@/lib/validation/result-pins';
import type { ResultPinSource } from '@/generated/prisma/enums';

import { nextResultPinSerial } from './counter';
import { notify } from './notifications';
import { listPublishedTermsForStudent } from './result-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Result-checker PINs. A PIN opens one student's report card for one term,
 * a set number of times, on the public result checker; once a term has a
 * PIN, it is also open in that student's portal and their parents' portal.
 *
 * The PIN is never stored in the clear: a keyed hash finds it and an
 * encrypted copy lets the buyer's receipt page show it again. Neither is
 * useful without AUTH_SECRET.
 */

export const RESULT_PIN_SETTINGS_KEY = 'results.pins';

export const DEFAULT_RESULT_PIN_SETTINGS: ResultPinSettings = {
  required: false,
  priceNaira: 1000,
  maxUses: 5,
  freeWithFullFees: false,
};

const PIN_HASH = 'result-pin';
const PIN_SEAL = 'result-pin-copy';
const VIEW_SEAL = 'result-view';
/** How long the checker keeps a result open after a PIN is used. */
export const RESULT_VIEW_SECONDS = 30 * 60;
export const RESULT_VIEW_COOKIE = 'nhc_result_view';

const coerce = (stored: unknown): ResultPinSettings => {
  const merged = {
    ...DEFAULT_RESULT_PIN_SETTINGS,
    ...(typeof stored === 'object' && stored ? stored : {}),
  };
  const parsed = resultPinSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_RESULT_PIN_SETTINGS;
};

export const getResultPinSettings = cache(async (): Promise<ResultPinSettings> => {
  const row = await db.setting.findUnique({
    where: { key: RESULT_PIN_SETTINGS_KEY },
    select: { value: true },
  });
  return coerce(row?.value);
});

export const updateResultPinSettings = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'result_pin.manage');
  const next = parseWith(resultPinSettingsSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.setting.findUnique({
      where: { key: RESULT_PIN_SETTINGS_KEY },
      select: { value: true },
    });
    const before = coerce(existing?.value);
    await tx.setting.upsert({
      where: { key: RESULT_PIN_SETTINGS_KEY },
      create: { key: RESULT_PIN_SETTINGS_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });
    const diff = diffSnapshots(before, next);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SETTING_UPDATED',
        entityType: 'Setting',
        entityId: RESULT_PIN_SETTINGS_KEY,
        entityLabel: 'Result PINs',
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return next;
  });
};

// ── PINs ────────────────────────────────────────────────────────────────────

const hashPin = (pin: string) => keyedHash(pin, serverEnv.AUTH_SECRET, PIN_HASH);

/** Twelve random digits from the operating system's CSPRNG. */
const newPin = () => String(randomInt(0, 1_000_000_000_000)).padStart(12, '0');

/** The PIN behind an encrypted copy, formatted 1234-5678-9012; null if unreadable. */
export const revealPin = (sealed: string): string | null => {
  const pin = openSecret(sealed, serverEnv.AUTH_SECRET, PIN_SEAL);
  return pin ? formatPin(pin) : null;
};

/** Creates a PIN inside the caller's transaction and returns it in the clear, once. */
export const createResultPin = async (
  tx: DbClient,
  input: {
    studentId: string;
    termId: string;
    source: ResultPinSource;
    maxUses: number;
    paymentId?: string;
    issuedById?: string | null;
  },
) => {
  const term = await tx.term.findUniqueOrThrow({
    where: { id: input.termId },
    select: { session: { select: { name: true } } },
  });
  let pin = newPin();
  // A clash in a trillion is unlikely, but a retry costs nothing.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await tx.resultPin.findUnique({
      where: { pinHash: hashPin(pin) },
      select: { id: true },
    });
    if (!clash) break;
    pin = newPin();
  }
  const serial = await nextResultPinSerial(tx, term.session.name);
  const record = await tx.resultPin.create({
    data: {
      serial,
      pinHash: hashPin(pin),
      pinSealed: sealSecret(pin, serverEnv.AUTH_SECRET, PIN_SEAL),
      studentId: input.studentId,
      termId: input.termId,
      source: input.source,
      maxUses: input.maxUses,
      paymentId: input.paymentId ?? null,
      issuedById: input.issuedById ?? null,
    },
    select: { id: true, serial: true, maxUses: true },
  });
  return { ...record, pin: formatPin(pin) };
};

/** Has this result been released (published for the class the student sat it in)? */
export const isResultReleased = async (studentId: string, termId: string) =>
  (await listPublishedTermsForStudent(studentId)).some((term) => term.termId === termId);

/**
 * Whether a portal may show this report card. With PINs switched off every
 * published result is open; with them on, a term opens once it has a PIN
 * (bought online, issued by the school, or free with fees) that has not been
 * cancelled, or, when the school gives PINs with fees, once the term's
 * invoice is paid in full.
 */
export const resultAccessFor = async (studentId: string, termId: string) => {
  const settings = await getResultPinSettings();
  if (!settings.required) return { open: true as const, settings };
  const [pin, paid] = await Promise.all([
    db.resultPin.findFirst({
      where: { studentId, termId, revokedAt: null },
      select: { id: true },
    }),
    settings.freeWithFullFees
      ? db.invoice.findFirst({
          where: { studentId, termId, status: 'PAID' },
          select: { id: true },
        })
      : null,
  ]);
  return { open: pin !== null || paid !== null, settings };
};

// ── Free with fees ──────────────────────────────────────────────────────────

const termLabelOf = (term: { name: keyof typeof TERM_LABEL; session: { name: string } }) =>
  `${TERM_LABEL[term.name]}, ${term.session.name}`;

/**
 * Called in the same transaction that marks an invoice paid in full: when the
 * school gives PINs with fees, the student gets one for that term (unless
 * they already have one). Returns the new PIN for the email, or null.
 */
export const grantPinForPaidFees = async (
  tx: DbClient,
  invoice: { studentId: string; termId: string; number: string },
) => {
  const settings = await getResultPinSettings();
  if (!settings.freeWithFullFees) return null;
  const existing = await tx.resultPin.findFirst({
    where: { studentId: invoice.studentId, termId: invoice.termId, revokedAt: null },
    select: { id: true },
  });
  if (existing) return null;
  const pin = await createResultPin(tx, {
    studentId: invoice.studentId,
    termId: invoice.termId,
    source: 'FEES_PAID',
    maxUses: settings.maxUses,
  });
  await recordAudit(
    {
      actor: { userId: null, label: 'Fees paid in full', type: 'SYSTEM' },
      action: 'PIN_ISSUED',
      entityType: 'ResultPin',
      entityId: pin.id,
      entityLabel: `${pin.serial} ${invoice.number}`,
      after: { freeWithFees: true, uses: pin.maxUses },
    },
    tx,
  );
  return { ...pin, studentId: invoice.studentId, termId: invoice.termId };
};

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

/** Emails (and texts, when a phone is known) a free PIN to the family. */
export const sendFeesPaidPin = async (
  pin: { pin: string; serial: string; maxUses: number; studentId: string; termId: string },
  to?: { name: string; email: string | null },
) => {
  const [student, term] = await Promise.all([
    db.student.findUnique({
      where: { id: pin.studentId },
      select: {
        firstName: true,
        lastName: true,
        admissionNumber: true,
        guardianName: true,
        guardianEmail: true,
        guardianPhone: true,
      },
    }),
    db.term.findUnique({
      where: { id: pin.termId },
      select: { name: true, session: { select: { name: true } } },
    }),
  ]);
  if (!student || !term) return;
  const name = to?.name ?? student.guardianName;
  await notify(
    { name, email: to?.email ?? student.guardianEmail, phone: student.guardianPhone },
    'result_pin_fees',
    {
      guardian: name,
      student: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      term: termLabelOf(term),
      pin: pin.pin,
      serial: pin.serial,
      uses: String(pin.maxUses),
      url: appUrl('/results/check'),
    },
    { subject: { type: 'ResultPin', id: pin.serial } },
  );
};

/**
 * For families who paid in full before the school switched free PINs on:
 * a PIN for every fully paid invoice of the term that has none yet.
 */
export const issueFeesPaidPins = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'result_pin.manage');
  const { termId } = parseWith(feesPaidPinsSchema, input);
  const settings = await getResultPinSettings();
  if (!settings.freeWithFullFees) {
    throw new PreconditionFailedError(
      'Switch on "Free PIN when the term\'s fees are paid in full" first.',
    );
  }
  const term = await db.term.findUnique({
    where: { id: termId },
    select: { name: true, session: { select: { name: true } } },
  });
  if (!term) throw new ValidationError([{ path: 'termId', message: 'Choose a term.' }]);
  const invoices = await db.invoice.findMany({
    where: {
      termId,
      status: 'PAID',
      student: { deletedAt: null, resultPins: { none: { termId, revokedAt: null } } },
    },
    select: { number: true, studentId: true, termId: true },
  });
  const created: NonNullable<Awaited<ReturnType<typeof grantPinForPaidFees>>>[] = [];
  // In batches, so one very large term never holds a single long transaction.
  for (let index = 0; index < invoices.length; index += 50) {
    const batch = invoices.slice(index, index + 50);
    const pins = await db.$transaction(
      async (tx) => {
        const made = [];
        for (const invoice of batch) {
          const pin = await grantPinForPaidFees(tx, invoice);
          if (pin) made.push(pin);
        }
        return made;
      },
      { timeout: 60_000 },
    );
    created.push(...pins);
  }
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'PIN_ISSUED',
    entityType: 'ResultPin',
    entityLabel: `${created.length} free PINs, ${termLabelOf(term)}`,
    after: { term: termLabelOf(term), count: created.length },
    ...auditContextFor(actor),
  });
  for (const pin of created) await sendFeesPaidPin(pin);
  return { issued: created.length, term: termLabelOf(term) };
};

/** The free PIN a fee payment produced, for the receipt page (the reference is unguessable). */
export const feesPaidPinFor = async (studentId: string, termId: string) => {
  const pin = await db.resultPin.findFirst({
    where: { studentId, termId, source: 'FEES_PAID', revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { serial: true, pinSealed: true, maxUses: true, useCount: true },
  });
  return pin ? { ...pin, value: revealPin(pin.pinSealed) } : null;
};

const normaliseName = (value: string) =>
  value.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase();

/**
 * The student behind an admission number, when the surname matches too.
 * Archived records are left out. One generic answer for every miss, so the
 * form cannot be used to find out which admission numbers exist.
 */
export const findStudentForPin = async (admissionNumber: string, lastName?: string) => {
  const student = await db.student.findFirst({
    where: {
      admissionNumber: { equals: admissionNumber, mode: 'insensitive' },
      deletedAt: null,
    },
    select: { id: true, firstName: true, lastName: true, admissionNumber: true },
  });
  if (
    !student ||
    (lastName !== undefined && normaliseName(student.lastName) !== normaliseName(lastName))
  ) {
    throw new ValidationError([
      {
        path: 'admissionNumber',
        message:
          'We could not find a student with that admission number and surname. Check both against the report card or school ID card.',
      },
    ]);
  }
  return student;
};

/** Terms with at least one released result, newest first, for the checker forms. */
export const listCheckableTerms = async () => {
  const terms = await db.term.findMany({
    where: { publications: { some: {} } },
    select: { id: true, name: true, startsOn: true, session: { select: { name: true } } },
    orderBy: { startsOn: 'desc' },
    take: 18,
  });
  return terms.map((term) => ({
    id: term.id,
    label: `${TERM_LABEL[term.name]}, ${term.session.name}`,
  }));
};

// ── The public result checker ───────────────────────────────────────────────

const mismatch = () =>
  new ValidationError([
    {
      path: 'pin',
      message:
        'That PIN does not match this admission number and term. Check all three and try again.',
    },
  ]);

const exhausted = (maxUses: number) =>
  new PreconditionFailedError(
    `This PIN has been used ${maxUses} ${maxUses === 1 ? 'time' : 'times'}, the most allowed. Buy a new PIN to open the result again.`,
  );

/**
 * Checks a PIN and uses it once. Returns a sealed, short-lived pass that the
 * result page reads from a cookie, so refreshing or printing the result does
 * not use the PIN again.
 */
export const redeemResultPin = async (input: unknown, client: ClientInfo) => {
  const data = parseWith(resultCheckSchema, input);
  await enforceRateLimit('result-check', `ip:${client.ipAddress ?? 'unknown'}`);
  await enforceRateLimit('result-check', `student:${data.admissionNumber}`);

  const pin = await db.resultPin.findUnique({
    where: { pinHash: hashPin(data.pin) },
    include: { student: { select: { admissionNumber: true, deletedAt: true } } },
  });
  if (
    !pin ||
    pin.student.deletedAt ||
    pin.student.admissionNumber.toUpperCase() !== data.admissionNumber ||
    pin.termId !== data.termId
  ) {
    throw mismatch();
  }
  if (pin.revokedAt) {
    throw new PreconditionFailedError(
      'This PIN has been cancelled. Please contact the school office.',
    );
  }
  if (pin.useCount >= pin.maxUses) throw exhausted(pin.maxUses);
  // A result withdrawn for correction cannot be shown; the PIN is not used up.
  if (!(await isResultReleased(pin.studentId, pin.termId))) {
    throw new PreconditionFailedError(
      'This result is not available at the moment, usually because it is being corrected. Your PIN has not been used. Please try again later.',
    );
  }

  const now = new Date();
  const useCount = await db.$transaction(async (tx) => {
    // The condition makes two simultaneous checks unable to pass the limit.
    const moved = await tx.resultPin.updateMany({
      where: { id: pin.id, revokedAt: null, useCount: { lt: pin.maxUses } },
      data: { useCount: { increment: 1 }, lastUsedAt: now, firstUsedAt: pin.firstUsedAt ?? now },
    });
    if (moved.count !== 1) return null;
    const { useCount: count } = await tx.resultPin.findUniqueOrThrow({
      where: { id: pin.id },
      select: { useCount: true },
    });
    await recordAudit(
      {
        actor: { userId: null, label: 'Result checker', type: 'PUBLIC' },
        action: 'PIN_USED',
        entityType: 'ResultPin',
        entityId: pin.id,
        entityLabel: pin.serial,
        after: { use: `${count} of ${pin.maxUses}` },
        ipAddress: client.ipAddress ?? null,
        userAgent: client.userAgent ?? null,
        requestId: client.requestId,
      },
      tx,
    );
    return count;
  });
  if (useCount === null) throw exhausted(pin.maxUses);

  const pass = sealSecret(
    JSON.stringify({ p: pin.id, e: now.getTime() + RESULT_VIEW_SECONDS * 1000 }),
    serverEnv.AUTH_SECRET,
    VIEW_SEAL,
  );
  return { pass, usesLeft: pin.maxUses - useCount };
};

/** Reads the pass the checker set. Null when it is missing, expired or the PIN was cancelled. */
export const openResultPass = async (pass: string | undefined) => {
  if (!pass) return null;
  const opened = openSecret(pass, serverEnv.AUTH_SECRET, VIEW_SEAL);
  if (!opened) return null;
  let parsed: { p?: unknown; e?: unknown };
  try {
    parsed = JSON.parse(opened) as { p?: unknown; e?: unknown };
  } catch {
    return null;
  }
  if (typeof parsed.p !== 'string' || typeof parsed.e !== 'number' || parsed.e < Date.now()) {
    return null;
  }
  const pin = await db.resultPin.findUnique({
    where: { id: parsed.p },
    select: {
      studentId: true,
      termId: true,
      serial: true,
      useCount: true,
      maxUses: true,
      revokedAt: true,
    },
  });
  if (!pin || pin.revokedAt) return null;
  return { ...pin, expiresAt: new Date(parsed.e) };
};

// ── Staff ───────────────────────────────────────────────────────────────────

/** A PIN for a cash payment, a scholarship or a replacement; shown to staff once. */
export const issueResultPin = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'result_pin.manage');
  const data = parseWith(issueResultPinSchema, input);
  const [student, term, settings] = await Promise.all([
    findStudentForPin(data.admissionNumber),
    db.term.findUnique({
      where: { id: data.termId },
      select: { id: true, name: true, session: { select: { name: true } } },
    }),
    getResultPinSettings(),
  ]);
  if (!term) throw new ValidationError([{ path: 'termId', message: 'Choose a term.' }]);
  const termLabel = `${TERM_LABEL[term.name]}, ${term.session.name}`;
  const studentName = `${student.firstName} ${student.lastName}`;

  const created = await db.$transaction(async (tx) => {
    const pin = await createResultPin(tx, {
      studentId: student.id,
      termId: term.id,
      source: 'ISSUED',
      maxUses: settings.maxUses,
      issuedById: auditActorFor(actor).userId,
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PIN_ISSUED',
        entityType: 'ResultPin',
        entityId: pin.id,
        entityLabel: `${pin.serial} ${student.admissionNumber}`,
        after: { student: studentName, term: termLabel, uses: pin.maxUses, note: data.note },
        ...auditContextFor(actor),
      },
      tx,
    );
    return pin;
  });
  return {
    id: created.id,
    serial: created.serial,
    pin: created.pin,
    maxUses: created.maxUses,
    studentName,
    admissionNumber: student.admissionNumber,
    termLabel,
  };
};

export const revokeResultPin = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'result_pin.manage');
  const { reason } = parseWith(revokeResultPinSchema, input);
  await db.$transaction(async (tx) => {
    const pin = await tx.resultPin.findUnique({
      where: { id },
      select: { serial: true, revokedAt: true },
    });
    if (!pin) throw new NotFoundError('PIN');
    if (pin.revokedAt) return;
    await tx.resultPin.update({ where: { id }, data: { revokedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PIN_REVOKED',
        entityType: 'ResultPin',
        entityId: id,
        entityLabel: pin.serial,
        after: { reason },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

const PAGE_SIZE = 50;

export const listResultPins = async (
  actor: ServiceActor,
  query: { q?: string | undefined; page?: number | undefined },
) => {
  assertCan(actor, 'result_pin.manage');
  const q = query.q?.trim();
  const page = Math.max(1, query.page ?? 1);
  const where = q
    ? {
        OR: [
          { serial: { contains: q, mode: 'insensitive' as const } },
          { student: { admissionNumber: { contains: q, mode: 'insensitive' as const } } },
          { student: { lastName: { contains: q, mode: 'insensitive' as const } } },
          { student: { firstName: { contains: q, mode: 'insensitive' as const } } },
        ],
      }
    : {};
  const [rows, total, sold] = await Promise.all([
    db.resultPin.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        serial: true,
        source: true,
        maxUses: true,
        useCount: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
        student: { select: { firstName: true, lastName: true, admissionNumber: true } },
        term: { select: { name: true, session: { select: { name: true } } } },
        payment: { select: { receiptNumber: true, amountKobo: true } },
      },
    }),
    db.resultPin.count({ where }),
    db.payment.aggregate({
      where: { purpose: 'RESULT_PIN', status: 'SUCCESS' },
      _sum: { amountKobo: true },
      _count: true,
    }),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      serial: row.serial,
      source: row.source,
      uses: `${row.useCount} of ${row.maxUses}`,
      lastUsedAt: row.lastUsedAt,
      revoked: row.revokedAt !== null,
      createdAt: row.createdAt,
      student: `${row.student.firstName} ${row.student.lastName}`,
      admissionNumber: row.student.admissionNumber,
      term: `${TERM_LABEL[row.term.name]}, ${row.term.session.name}`,
      receipt: row.payment?.receiptNumber ?? null,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    soldCount: sold._count,
    soldKobo: sold._sum.amountKobo ?? 0,
  };
};
