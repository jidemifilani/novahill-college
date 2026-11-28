import 'server-only';

import { randomBytes } from 'node:crypto';

import {
  AppError,
  ConflictError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { db } from '@/lib/db';
import { isProduction, serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { formatNaira } from '@/lib/money';
import {
  PROVIDER_ENUM,
  PROVIDER_LABEL,
  providerFromEnum,
  type ProviderName,
} from '@/lib/payments/providers';
import { TERM_LABEL } from '@/lib/labels';
import { enforceRateLimit } from '@/lib/rate-limit';
import type { ClientInfo } from '@/lib/request';
import { feePaymentSchema } from '@/lib/validation/billing';
import { parentResultPinSchema, resultPinPurchaseSchema } from '@/lib/validation/result-pins';
import type { PaymentPurpose } from '@/generated/prisma/enums';

import { getCurrentTerm } from './academic-service';
import { PURPOSE_LABEL, applyPaymentToInvoice } from './billing-service';
import { nextReceiptNumber } from './counter';
import { notify } from './notifications';
import { acceptanceFeeKobo, applicationFeeKobo, getOperations } from './operations-service';
import { assertParentOf } from './parent-service';
import { alertSecurityEvent } from './security-alerts';
import { GatewayError, gatewayFor } from './payments/gateway';
import { checkoutProviders, findProvider, type ResolvedProvider } from './payments/settings';
import {
  createResultPin,
  findStudentForPin,
  getResultPinSettings,
  isResultReleased,
  sendFeesPaidPin,
} from './result-pin-service';
import { getSchoolProfile } from './settings-service';

/**
 * Online payments (recommendations 21 and 22): school fees from the parent
 * portal, and the application and acceptance fees from an applicant's page.
 */

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

const newReference = () => `NHC-${randomBytes(12).toString('hex')}`;

/** What the pay buttons offer: every provider switched on, in order. */
export const checkoutOptions = async () =>
  (await checkoutProviders()).map(({ name, label, mode }) => ({ name, label, mode }));

export type CheckoutOption = Awaited<ReturnType<typeof checkoutOptions>>[number];

/** The provider the payer asked for (it must be switched on), or the first one. */
const pickProvider = async (requested?: ProviderName): Promise<ResolvedProvider> => {
  const providers = await checkoutProviders();
  if (providers.length === 0) {
    throw new PreconditionFailedError(
      'Online payment is not available yet. Please pay by bank transfer or at the bursary.',
    );
  }
  if (!requested) return providers[0] as ResolvedProvider;
  const chosen = providers.find((provider) => provider.name === requested);
  if (!chosen) {
    throw new ValidationError([
      {
        path: 'provider',
        message: `${PROVIDER_LABEL[requested]} is not available. Choose another way to pay.`,
      },
    ]);
  }
  return chosen;
};

/** Payments started before providers were recorded: the gateway of the day. */
const legacyProvider = (): ProviderName => (isProduction ? 'paystack' : 'simulator');

const begin = async (input: {
  provider: ResolvedProvider;
  purpose: PaymentPurpose;
  amountKobo: number;
  invoiceId?: string;
  applicationId?: string;
  studentId?: string;
  termId?: string;
  payerName: string;
  payerEmail: string;
  metadata: Record<string, string>;
}) => {
  const reference = newReference();
  await db.payment.create({
    data: {
      reference,
      purpose: input.purpose,
      method: 'ONLINE',
      provider: PROVIDER_ENUM[input.provider.name],
      status: 'PENDING',
      amountKobo: input.amountKobo,
      invoiceId: input.invoiceId ?? null,
      applicationId: input.applicationId ?? null,
      studentId: input.studentId ?? null,
      termId: input.termId ?? null,
      payerName: input.payerName.slice(0, 160),
      payerEmail: input.payerEmail,
    },
  });
  try {
    const school = await getSchoolProfile();
    const { authorizationUrl } = await gatewayFor(input.provider).initialize({
      reference,
      amountKobo: input.amountKobo,
      email: input.payerEmail,
      name: input.payerName,
      title: school.schoolName,
      callbackUrl: appUrl('/pay/callback'),
      metadata: { purpose: input.purpose, ...input.metadata },
    });
    return { reference, authorizationUrl };
  } catch (error) {
    await db.payment.update({
      where: { reference },
      data: { status: 'FAILED', failureReason: 'Could not start checkout' },
    });
    logger.error('Payment gateway refused to start checkout', {
      error,
      provider: input.provider.name,
    });
    throw new AppError(
      'INTERNAL_ERROR',
      502,
      error instanceof GatewayError
        ? 'The payment service did not respond. Please try again in a few minutes.'
        : 'Payment could not be started. Please try again.',
    );
  }
};

/** A parent pays all or part of a child's invoice. */
export const startFeePayment = async (guardian: CurrentGuardian, input: unknown) => {
  const data = parseWith(feePaymentSchema, input);
  const provider = await pickProvider(data.provider);
  await enforceRateLimit('payment-init', guardian.id);
  const invoice = await db.invoice.findUnique({
    where: { id: data.invoiceId },
    include: {
      student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
    },
  });
  if (!invoice || invoice.status === 'VOID') throw new NotFoundError('Invoice');
  assertParentOf(guardian, invoice.studentId);
  const balance = invoice.totalKobo - invoice.paidKobo;
  if (balance <= 0) throw new ConflictError('This invoice is already paid in full.');
  const amountKobo = data.amountNaira ? Math.round(data.amountNaira * 100) : balance;
  if (amountKobo > balance) {
    throw new ValidationError([
      { path: 'amountNaira', message: `The balance is ${formatNaira(balance)}. Pay that or less.` },
    ]);
  }
  return begin({
    provider,
    purpose: 'SCHOOL_FEES',
    amountKobo,
    invoiceId: invoice.id,
    payerName: guardian.fullName,
    payerEmail: guardian.email,
    metadata: {
      invoice: invoice.number,
      student: `${invoice.student.firstName} ${invoice.student.lastName}`,
      admissionNumber: invoice.student.admissionNumber,
    },
  });
};

/** Application fee, or the acceptance fee once an offer has been made. */
export const startApplicantPayment = async (
  applicationId: string,
  purpose: 'APPLICATION_FEE' | 'ACCEPTANCE_FEE',
  requested?: ProviderName,
) => {
  const provider = await pickProvider(requested);
  await enforceRateLimit('payment-init', applicationId);
  const [application, ops] = await Promise.all([
    db.application.findFirst({ where: { id: applicationId, deletedAt: null } }),
    getOperations(),
  ]);
  if (!application) throw new NotFoundError('Application');
  const amountKobo =
    purpose === 'APPLICATION_FEE' ? applicationFeeKobo(ops) : acceptanceFeeKobo(ops);
  if (amountKobo <= 0) throw new PreconditionFailedError('There is no fee to pay.');
  if (purpose === 'APPLICATION_FEE' && application.applicationFeePaidAt) {
    throw new ConflictError('The application fee has already been paid.');
  }
  if (purpose === 'ACCEPTANCE_FEE') {
    if (application.status !== 'OFFERED') {
      throw new PreconditionFailedError(
        'The acceptance fee is paid once a place has been offered.',
      );
    }
    if (application.offerAcceptedAt)
      throw new ConflictError('This offer has already been accepted.');
  }
  return begin({
    provider,
    purpose,
    amountKobo,
    applicationId: application.id,
    payerName: application.guardianName,
    payerEmail: application.guardianEmail,
    metadata: {
      application: application.reference,
      applicant: `${application.firstName} ${application.lastName}`,
    },
  });
};

// ── Result PINs ─────────────────────────────────────────────────────────────

/** Checks the result is out and PINs are on sale, then opens checkout for one PIN. */
const beginResultPin = async (input: {
  provider: ResolvedProvider;
  student: { id: string; firstName: string; lastName: string; admissionNumber: string };
  termId: string;
  payerName: string;
  payerEmail: string;
}) => {
  const [settings, term] = await Promise.all([
    getResultPinSettings(),
    db.term.findUnique({
      where: { id: input.termId },
      select: { name: true, session: { select: { name: true } } },
    }),
  ]);
  if (settings.priceNaira <= 0) {
    throw new PreconditionFailedError(
      'Result PINs are not sold online. Please ask the school office for one.',
    );
  }
  if (!term || !(await isResultReleased(input.student.id, input.termId))) {
    throw new ValidationError([
      {
        path: 'termId',
        message:
          "That term's result is not out yet for this student. You can buy a PIN once it is released.",
      },
    ]);
  }
  return begin({
    provider: input.provider,
    purpose: 'RESULT_PIN',
    amountKobo: settings.priceNaira * 100,
    studentId: input.student.id,
    termId: input.termId,
    payerName: input.payerName,
    payerEmail: input.payerEmail,
    metadata: {
      student: `${input.student.firstName} ${input.student.lastName}`,
      admissionNumber: input.student.admissionNumber,
      term: `${TERM_LABEL[term.name]}, ${term.session.name}`,
    },
  });
};

/** Anyone with the admission number and surname can buy a PIN (the result checker). */
export const startResultPinPurchase = async (input: unknown, client: ClientInfo) => {
  const data = parseWith(resultPinPurchaseSchema, input);
  const provider = await pickProvider(data.provider);
  await enforceRateLimit('payment-init', `ip:${client.ipAddress ?? 'unknown'}`);
  const student = await findStudentForPin(data.admissionNumber, data.lastName);
  return beginResultPin({
    provider,
    student,
    termId: data.termId,
    payerName: data.payerName,
    payerEmail: data.payerEmail,
  });
};

/** A parent buys a PIN for their own child from the parent portal. */
export const startParentResultPinPurchase = async (guardian: CurrentGuardian, input: unknown) => {
  const data = parseWith(parentResultPinSchema, input);
  assertParentOf(guardian, data.studentId);
  const provider = await pickProvider(data.provider);
  await enforceRateLimit('payment-init', guardian.id);
  const student = await db.student.findFirst({
    where: { id: data.studentId, deletedAt: null },
    select: { id: true, firstName: true, lastName: true, admissionNumber: true },
  });
  if (!student) throw new NotFoundError('Student');
  return beginResultPin({
    provider,
    student,
    termId: data.termId,
    payerName: guardian.fullName,
    payerEmail: guardian.email,
  });
};

/** With no acceptance fee configured, accepting an offer is one click. */
export const acceptOfferWithoutFee = async (applicationId: string) => {
  const ops = await getOperations();
  if (acceptanceFeeKobo(ops) > 0) {
    throw new PreconditionFailedError('Please pay the acceptance fee to accept the offer.');
  }
  const application = await db.application.findFirst({
    where: { id: applicationId, deletedAt: null },
  });
  if (!application) throw new NotFoundError('Application');
  if (application.status !== 'OFFERED') {
    throw new PreconditionFailedError('Only an open offer can be accepted.');
  }
  if (application.offerAcceptedAt) return;
  await db.$transaction(async (tx) => {
    await tx.application.update({
      where: { id: applicationId },
      data: { offerAcceptedAt: new Date() },
    });
    await recordAudit(
      {
        actor: { userId: null, label: application.guardianEmail, type: 'PUBLIC' },
        action: 'APPROVED',
        entityType: 'Application',
        entityId: applicationId,
        entityLabel: application.reference,
        after: { offerAccepted: true },
      },
      tx,
    );
  });
};

// ── Confirmation ────────────────────────────────────────────────────────────

export type ConfirmOutcome = 'success' | 'failed' | 'pending' | 'unknown';

/**
 * Confirms a payment with the gateway. Safe to call any number of times, from
 * the browser callback and the webhook at once: only the first call that
 * moves the payment out of PENDING applies the money.
 */
export const confirmPayment = async (
  reference: string,
  source: 'callback' | 'webhook',
): Promise<ConfirmOutcome> => {
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.method !== 'ONLINE') return 'unknown';
  if (payment.status === 'SUCCESS') return 'success';
  if (payment.status === 'FAILED') return 'failed';

  const providerName = payment.provider ? providerFromEnum(payment.provider) : legacyProvider();
  const provider = await findProvider(providerName);
  if (!provider) {
    // Its keys were removed while the payment was open; the webhook or a
    // later visit confirms it once they are back.
    logger.warn('Cannot verify a payment: its provider has no keys', { reference, providerName });
    return 'pending';
  }
  const label = provider.label;
  const result = await gatewayFor(provider).verify(reference);
  if (result.status === 'pending') return 'pending';

  if (result.status === 'failed') {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: result.message?.slice(0, 300) ?? 'Declined' },
    });
    await recordAudit({
      actor: {
        userId: null,
        label: source === 'webhook' ? label : payment.payerName,
        type: 'SYSTEM',
      },
      action: 'PAYMENT_FAILED',
      entityType: 'Payment',
      entityId: payment.id,
      entityLabel: reference,
      after: { reason: result.message ?? 'Declined' },
    });
    return 'failed';
  }

  // Never trust an amount the gateway did not confirm exactly.
  if (result.amountKobo !== payment.amountKobo || result.currency !== 'NGN') {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: 'Amount did not match the gateway' },
    });
    await alertSecurityEvent(
      { label: 'payment check', ipAddress: undefined },
      {
        title: `payment amount mismatch on ${reference}`,
        detail: `Expected ${formatNaira(payment.amountKobo)} NGN, the gateway reported ${result.amountKobo} ${result.currency}. The payment was not applied. Check it in the ${label} dashboard.`,
      },
    );
    return 'failed';
  }

  const [term, pinSettings] = await Promise.all([getCurrentTerm(), getResultPinSettings()]);
  const applied = await db.$transaction(async (tx) => {
    const receiptNumber = await nextReceiptNumber(tx, term?.session.name ?? '0000/0000');
    const moved = await tx.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: {
        status: 'SUCCESS',
        receiptNumber,
        paidAt: result.paidAt ?? new Date(),
        channel: result.channel,
        providerReference: result.providerReference,
      },
    });
    if (moved.count !== 1) return null;
    const freePin = payment.invoiceId
      ? (await applyPaymentToInvoice(tx, payment.invoiceId, payment.amountKobo)).freePin
      : null;
    if (payment.applicationId && payment.purpose === 'APPLICATION_FEE') {
      await tx.application.update({
        where: { id: payment.applicationId },
        data: { applicationFeePaidAt: new Date() },
      });
    }
    if (payment.applicationId && payment.purpose === 'ACCEPTANCE_FEE') {
      await tx.application.update({
        where: { id: payment.applicationId },
        data: { offerAcceptedAt: new Date() },
      });
    }
    // The PIN is made in the same transaction, so a paid PIN can never go missing.
    const pin =
      payment.purpose === 'RESULT_PIN' && payment.studentId && payment.termId
        ? await createResultPin(tx, {
            studentId: payment.studentId,
            termId: payment.termId,
            source: 'PURCHASED',
            maxUses: pinSettings.maxUses,
            paymentId: payment.id,
          })
        : null;
    await recordAudit(
      {
        actor: {
          userId: null,
          label: source === 'webhook' ? label : payment.payerName,
          type: 'SYSTEM',
        },
        action: 'PAYMENT_RECEIVED',
        entityType: 'Payment',
        entityId: payment.id,
        entityLabel: `${receiptNumber} ${PURPOSE_LABEL[payment.purpose]}`,
        after: {
          amount: formatNaira(payment.amountKobo),
          channel: result.channel,
          provider: label,
          source,
          ...(pin ? { pinSerial: pin.serial } : {}),
        },
      },
      tx,
    );
    return { receiptNumber, pin, freePin };
  });
  if (!applied) return 'success';
  if (applied.freePin) {
    await sendFeesPaidPin(applied.freePin, { name: payment.payerName, email: payment.payerEmail });
  }

  const callbackUrl = appUrl(`/pay/callback?reference=${encodeURIComponent(reference)}`);
  if (applied.pin && payment.studentId && payment.termId) {
    const [student, pinTerm] = await Promise.all([
      db.student.findUnique({
        where: { id: payment.studentId },
        select: { firstName: true, lastName: true, admissionNumber: true },
      }),
      db.term.findUnique({
        where: { id: payment.termId },
        select: { name: true, session: { select: { name: true } } },
      }),
    ]);
    await notify(
      { name: payment.payerName, email: payment.payerEmail },
      'result_pin',
      {
        guardian: payment.payerName,
        student: student ? `${student.firstName} ${student.lastName}` : 'your child',
        admissionNumber: student?.admissionNumber ?? '',
        term: pinTerm ? `${TERM_LABEL[pinTerm.name]}, ${pinTerm.session.name}` : '',
        pin: applied.pin.pin,
        serial: applied.pin.serial,
        uses: String(applied.pin.maxUses),
        amount: formatNaira(payment.amountKobo),
        receipt: applied.receiptNumber,
        url: appUrl('/results/check'),
        receiptUrl: callbackUrl,
      },
      { subject: { type: 'Payment', id: payment.id } },
    );
    return 'success';
  }

  await notify(
    { name: payment.payerName, email: payment.payerEmail },
    'payment_received',
    {
      guardian: payment.payerName,
      amount: formatNaira(payment.amountKobo),
      purpose: PURPOSE_LABEL[payment.purpose].toLowerCase(),
      receipt: applied.receiptNumber,
      url: callbackUrl,
    },
    { subject: { type: 'Payment', id: payment.id } },
  );
  return 'success';
};

/** What the callback page shows. The reference is unguessable, so it can show a receipt. */
export const getPaymentForCallback = async (reference: string) =>
  db.payment.findUnique({
    where: { reference },
    select: {
      reference: true,
      receiptNumber: true,
      purpose: true,
      status: true,
      amountKobo: true,
      paidAt: true,
      channel: true,
      failureReason: true,
      payerName: true,
      invoice: {
        select: {
          number: true,
          status: true,
          student: { select: { id: true, firstName: true, lastName: true } },
          term: { select: { id: true, name: true, session: { select: { name: true } } } },
        },
      },
      application: { select: { reference: true, firstName: true, lastName: true } },
      student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
      term: { select: { id: true, name: true, session: { select: { name: true } } } },
      resultPin: {
        select: { serial: true, pinSealed: true, maxUses: true, useCount: true, revokedAt: true },
      },
    },
  });
