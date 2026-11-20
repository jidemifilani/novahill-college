import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError, BadRequestError, ConflictError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { authenticateParent } from '@/server/auth-service';
import {
  addGuardianToStudent,
  assertParentOf,
  completeParentLink,
  listChildrenForParent,
  requestParentReset,
  unlinkGuardian,
} from '@/server/parent-service';
import { notifyResultsPublished, setPublication } from '@/server/result-service';

import { PASSWORD, context, createAcademics, createStaff, resetDatabase } from './helpers';

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async (message: { to: string; subject: string; text: string }) => {
    sent.push(message);
  },
}));

/** Pulls the activation or reset token out of the last email to an address. */
const tokenFromEmail = (to: string) => {
  const message = [...sent].reverse().find((entry) => entry.to === to);
  const match = message?.text.match(/token=([^\s&]+)/);
  if (!match?.[1]) throw new Error(`no link emailed to ${to}`);
  return decodeURIComponent(match[1]);
};

const inviteInput = {
  email: 'Mum@Example.com',
  firstName: 'Ngozi',
  lastName: 'Eze',
  phone: '0803 111 2222',
  relationship: 'Mother',
};

const asGuardian = async (guardianId: string): Promise<CurrentGuardian> => {
  const row = await db.guardian.findUniqueOrThrow({
    where: { id: guardianId },
    include: { children: true },
  });
  return {
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    fullName: `${row.firstName} ${row.lastName}`,
    phone: row.phone,
    preferredChannel: row.preferredChannel,
    sessionId: 'test',
    childIds: row.children.map((child) => child.studentId),
  };
};

describe('parent accounts (recommendation 25)', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('invites a new parent, who activates, is signed in and then signs in by password', async () => {
    const { actor } = await createStaff('admissions_officer');
    const { ada } = await createAcademics();
    const result = await addGuardianToStudent(actor, ada.id, inviteInput);
    expect(result).toMatchObject({ invited: true, created: true });

    const token = tokenFromEmail('mum@example.com');
    const session = await completeParentLink(
      { token, password: PASSWORD, confirmPassword: PASSWORD },
      context(),
    );
    expect(session.token.length).toBeGreaterThan(30);
    // The link is single-use.
    await expect(
      completeParentLink({ token, password: PASSWORD, confirmPassword: PASSWORD }, context()),
    ).rejects.toBeInstanceOf(BadRequestError);

    const login = await authenticateParent(
      { email: 'mum@example.com', password: PASSWORD },
      context(),
    );
    expect(login.guardianId).toBe(result.guardianId);
    const row = await db.guardian.findUniqueOrThrow({ where: { id: result.guardianId } });
    expect(row.status).toBe('ACTIVE');
  });

  it('adds a second child to an existing account instead of making another', async () => {
    const { actor } = await createStaff('admissions_officer');
    const { ada, chidi } = await createAcademics();
    const first = await addGuardianToStudent(actor, ada.id, inviteInput);
    const second = await addGuardianToStudent(actor, chidi.id, {
      ...inviteInput,
      relationship: 'Aunt',
    });
    expect(second.guardianId).toBe(first.guardianId);
    expect(second.created).toBe(false);
    await expect(addGuardianToStudent(actor, ada.id, inviteInput)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(await db.guardian.count()).toBe(1);
  });

  it('shows a parent only their own children', async () => {
    const { actor } = await createStaff('admissions_officer');
    const { ada, bola } = await createAcademics();
    const { guardianId } = await addGuardianToStudent(actor, ada.id, inviteInput);
    const guardian = await asGuardian(guardianId);
    const children = await listChildrenForParent(guardian);
    expect(children.map((child) => child.id)).toEqual([ada.id]);
    expect(() => assertParentOf(guardian, bola.id)).toThrow(/linked to your account/);
  });

  it('refuses staff without guardian.manage', async () => {
    const { actor } = await createStaff('teacher');
    const { ada } = await createAcademics();
    await expect(addGuardianToStudent(actor, ada.id, inviteInput)).rejects.toBeInstanceOf(AppError);
  });

  it('signs a parent out everywhere when their last child is unlinked', async () => {
    const { actor } = await createStaff('principal');
    const { ada } = await createAcademics();
    const { guardianId } = await addGuardianToStudent(actor, ada.id, inviteInput);
    await completeParentLink(
      { token: tokenFromEmail('mum@example.com'), password: PASSWORD, confirmPassword: PASSWORD },
      context(),
    );
    await unlinkGuardian(actor, ada.id, guardianId);
    expect(await db.session.count({ where: { guardianId, revokedAt: null } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: 'UNLINKED' } })).toBe(1);
  });

  it('answers a reset request for an unknown email without sending anything', async () => {
    await requestParentReset('nobody@example.com', context());
    expect(sent).toHaveLength(0);
  });
});

describe('notifications (recommendations 26 and 27)', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('tells each family when results are published, by email and WhatsApp', async () => {
    const { actor } = await createStaff('exams_officer');
    const { term, jssGold, ada } = await createAcademics();
    const { actor: office } = await createStaff('admissions_officer');
    await addGuardianToStudent(office, ada.id, inviteInput);

    const result = await setPublication(actor, {
      classId: jssGold.id,
      termId: term.id,
      published: true,
    });
    expect(result.newlyPublished).toBe(true);
    await notifyResultsPublished(jssGold.id, term.id);

    const logs = await db.notificationLog.findMany({ where: { template: 'results_published' } });
    // Ada's linked parent gets email + WhatsApp; Bola's record contact gets WhatsApp only (no email).
    expect(logs.filter((log) => log.channel === 'EMAIL')).toHaveLength(1);
    expect(logs.filter((log) => log.channel === 'WHATSAPP')).toHaveLength(2);
    // Outside production the gateways use the log transport.
    expect(logs.every((log) => log.status === 'LOGGED')).toBe(true);
    expect(logs.find((log) => log.channel === 'WHATSAPP')?.recipient).toMatch(/^\+234/);

    // Publishing again changes nothing and is not "new".
    const again = await setPublication(actor, {
      classId: jssGold.id,
      termId: term.id,
      published: true,
    });
    expect(again.newlyPublished).toBe(false);
  });
});
