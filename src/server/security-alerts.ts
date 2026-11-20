import 'server-only';

import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { sendMail } from '@/lib/mailer';
import { SUPER_ADMIN_ROLE_KEY } from '@/lib/rbac/permissions';
import { formatDateTime } from '@/lib/utils';

import type { ServiceActor } from './types';

/**
 * Security alerts (recommendation 17).
 *
 * A few actions are worth a human noticing even when they are legitimate:
 * role and permission changes, withdrawn results, bulk exports of personal
 * data and two-factor changes. Every active Super Admin is emailed, plus
 * SECURITY_ALERT_EMAIL when set. The person who acted is told too, so a
 * hijacked session shows up in its owner's inbox.
 *
 * Alerts are sent after the change has committed and never throw: a mail
 * outage must not block the action or roll it back.
 */

export type SecurityAlert = { title: string; detail: string };

const recipients = async (): Promise<string[]> => {
  const admins = await db.user.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      roles: { some: { role: { key: SUPER_ADMIN_ROLE_KEY, deletedAt: null } } },
    },
    select: { email: true },
  });
  const set = new Set(admins.map((admin) => admin.email));
  if (serverEnv.SECURITY_ALERT_EMAIL) set.add(serverEnv.SECURITY_ALERT_EMAIL);
  return [...set];
};

export const alertSecurityEvent = async (
  actor: Pick<ServiceActor, 'label' | 'ipAddress'>,
  alert: SecurityAlert,
): Promise<void> => {
  try {
    const to = await recipients();
    const when = formatDateTime(new Date());
    const text = [
      alert.detail,
      '',
      `Who: ${actor.label}`,
      `When: ${when} (Lagos time)`,
      `From: ${actor.ipAddress ?? 'unknown address'}`,
      '',
      'If you did not expect this, sign in, check the audit log, and revoke the',
      "person's sessions from Staff accounts.",
      `${serverEnv.APP_URL}/admin/audit`,
    ].join('\n');
    await Promise.allSettled(
      to.map((address) =>
        sendMail({ to: address, subject: `Security notice: ${alert.title}`, text }),
      ),
    );
  } catch (error) {
    logger.error('Security alert could not be sent', { title: alert.title, error });
  }
};
