import 'server-only';

import { db } from '@/lib/db';
import { isProduction, mfaEnforced, serverEnv } from '@/lib/env';
import { assertCan } from '@/lib/rbac/guard';

import { channelStatus } from './notifications';
import { checkoutProviders } from './payments/settings';
import { DEFAULT_OPERATIONS, getOperations } from './operations-service';
import { DEFAULT_SCHOOL_PROFILE, getSchoolProfile } from './settings-service';
import { getContentSettings } from './site-settings';
import type { ServiceActor } from './types';

/**
 * Launch checklist (recommendation 6 and friends). Each check reads live
 * configuration and data, so the page stays true after launch too: if
 * someone switches mail back to the console, the checklist says so.
 */

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'info';

export type LaunchCheck = {
  id: string;
  title: string;
  status: CheckStatus;
  detail: string;
  fix?: string;
  href?: string;
};

type CheckFn = () => Promise<LaunchCheck>;

/** In production a gap is a failure; locally it is a reminder. */
const gap = (): CheckStatus => (isProduction ? 'fail' : 'warn');

const SAMPLE_DOMAIN = '@novahill.example';

const checks: CheckFn[] = [
  async () => {
    const sample = await db.user.count({
      where: { deletedAt: null, status: 'ACTIVE', email: { endsWith: SAMPLE_DOMAIN } },
    });
    return {
      id: 'sample-staff',
      title: 'Sample staff accounts are switched off',
      status: sample === 0 ? 'ok' : gap(),
      detail:
        sample === 0
          ? 'No sample staff account can sign in.'
          : `${sample} sample account(s) ending in ${SAMPLE_DOMAIN} can still sign in with the documented password.`,
      fix: 'Create real staff accounts, then archive every sample account.',
      href: '/admin/staff',
    };
  },
  async () => {
    const profile = await getSchoolProfile();
    const placeholder =
      profile.phone === DEFAULT_SCHOOL_PROFILE.phone ||
      profile.email.endsWith('.example') ||
      profile.address === DEFAULT_SCHOOL_PROFILE.address;
    return {
      id: 'school-profile',
      title: 'School details are real',
      status: placeholder ? gap() : 'ok',
      detail: placeholder
        ? 'The phone, email or address is still the sample value.'
        : 'Name, contacts and address have been changed from the samples.',
      fix: 'Enter the real contact details, and replace the copy in src/content/site.ts.',
      href: '/admin/settings',
    };
  },
  async () => {
    const { visibility } = await getContentSettings();
    return {
      id: 'visibility',
      title: 'The site is open to the public',
      status: visibility === 'public' ? 'ok' : 'info',
      detail:
        visibility === 'public'
          ? 'Search engines may list the public pages.'
          : 'It is a demonstration: hidden from search engines, with a notice on every public page.',
      fix: 'Once everything above is real, choose "Open to the public" in Content settings.',
      href: '/admin/content-settings',
    };
  },
  async () => ({
    id: 'mail',
    title: 'Email is delivered',
    status: serverEnv.MAIL_TRANSPORT === 'smtp' ? 'ok' : gap(),
    detail:
      serverEnv.MAIL_TRANSPORT === 'smtp'
        ? `Mail goes out through ${serverEnv.SMTP_HOST ?? 'the SMTP server'}.`
        : 'MAIL_TRANSPORT is "log": emails are printed to the server console, not sent.',
    fix: 'Set MAIL_TRANSPORT=smtp with a transactional mail provider, and add SPF, DKIM and DMARC records for the sending domain.',
  }),
  async () => {
    const url = new URL(serverEnv.APP_URL);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return {
      id: 'app-url',
      title: 'The site has its public https address',
      status: url.protocol === 'https:' && !local ? 'ok' : gap(),
      detail: `APP_URL is ${serverEnv.APP_URL}. Links in emails, the sitemap and share images use it.`,
      fix: 'Set APP_URL to the school domain, for example https://www.novahill.edu.ng.',
    };
  },
  async () => ({
    id: 'error-alerts',
    title: 'Server errors reach a person',
    status: serverEnv.ERROR_WEBHOOK_URL || serverEnv.ERROR_ALERT_EMAIL ? 'ok' : 'warn',
    detail:
      serverEnv.ERROR_WEBHOOK_URL || serverEnv.ERROR_ALERT_EMAIL
        ? 'Unhandled errors are pushed to the configured webhook or inbox.'
        : 'Errors are only written to the server log.',
    fix: 'Set ERROR_WEBHOOK_URL (Slack, Teams, Google Chat or Discord) or ERROR_ALERT_EMAIL.',
  }),
  async () => ({
    id: 'cron',
    title: 'Nightly maintenance can run',
    status: serverEnv.CRON_SECRET ? 'ok' : 'warn',
    detail: serverEnv.CRON_SECRET
      ? 'The daily job (data retention and clean-up) accepts the scheduler.'
      : 'CRON_SECRET is not set, so the daily job refuses every call.',
    fix: 'Set CRON_SECRET in the deployment. vercel.json already schedules the job.',
  }),
  async () => ({
    id: 'search-console',
    title: 'Search Console ownership is verified',
    status: serverEnv.GOOGLE_SITE_VERIFICATION ? 'ok' : 'info',
    detail: serverEnv.GOOGLE_SITE_VERIFICATION
      ? 'The verification tag is on every page. Submit /sitemap.xml in Search Console.'
      : 'No Google verification tag is set.',
    fix: 'Add the site in Google Search Console, copy the HTML-tag value into GOOGLE_SITE_VERIFICATION, then submit /sitemap.xml. Also claim the Google Business Profile.',
  }),
  async () => {
    const ops = await getOperations();
    const placeholder = ops.dpoEmail === DEFAULT_OPERATIONS.dpoEmail;
    return {
      id: 'dpo',
      title: 'A data protection contact is named',
      status: placeholder ? gap() : 'ok',
      detail: placeholder
        ? 'The privacy notice still shows the sample contact.'
        : `${ops.dpoName} (${ops.dpoEmail}) is named on the privacy notice.`,
      fix: 'Name the person who answers data requests under Operations in School settings.',
      href: '/admin/settings',
    };
  },
  async () => {
    const ops = await getOperations();
    const charges = ops.applicationFeeNaira > 0 || ops.acceptanceFeeNaira > 0;
    const bank = Boolean(ops.bankName && ops.bankAccountNumber && ops.bankAccountName);
    return {
      id: 'bank',
      title: 'Bank details are set for transfers',
      status: bank ? 'ok' : charges ? 'warn' : 'info',
      detail: bank
        ? `${ops.bankName}, ${ops.bankAccountName}.`
        : 'Invoices and offer letters cannot show transfer details yet.',
      fix: 'Add the bank, account name and NUBAN under Operations in School settings.',
      href: '/admin/settings',
    };
  },
  async () => {
    const without = await db.user.count({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        mfaEnabledAt: null,
        roles: {
          some: { role: { deletedAt: null, level: { lte: serverEnv.MFA_REQUIRED_LEVEL } } },
        },
      },
    });
    return {
      id: 'mfa',
      title: 'Senior staff use two-factor sign-in',
      status: without === 0 && mfaEnforced ? 'ok' : mfaEnforced ? 'warn' : gap(),
      detail: !mfaEnforced
        ? 'MFA_ENFORCEMENT is "optional", so senior staff can sign in with a password alone.'
        : without === 0
          ? 'Every senior account has an authenticator app.'
          : `${without} senior account(s) will be asked to set it up at their next sign-in.`,
      fix: 'Leave MFA_ENFORCEMENT unset or "required" in production. Each person sets it up under My account.',
      href: '/admin/staff',
    };
  },
  async () => {
    const { whatsapp, sms } = await channelStatus();
    const live = [whatsapp === 'cloud' ? 'WhatsApp' : null, sms === 'termii' ? 'SMS' : null].filter(
      Boolean,
    );
    return {
      id: 'messaging',
      title: 'Families get WhatsApp or SMS updates',
      status: live.length === 2 ? 'ok' : 'warn',
      detail:
        live.length > 0
          ? `${live.join(' and ')} ${live.length === 1 ? 'is' : 'are'} live.${live.length === 1 ? ' Add the other as a fallback.' : ''}`
          : 'Neither WhatsApp nor SMS is configured, so updates go by email only.',
      fix: 'Connect WhatsApp under WhatsApp settings (submit the templates listed in the README) and set up a Termii sender ID, then send a test from Notifications.',
      href: '/admin/notifications',
    };
  },
  async () => {
    const providers = await checkoutProviders();
    const live = providers.filter(
      (provider) => provider.name !== 'simulator' && provider.mode === 'live',
    );
    const test = providers.filter(
      (provider) => provider.name !== 'simulator' && provider.mode === 'test',
    );
    const names = (list: typeof providers) => list.map((provider) => provider.label).join(' and ');
    return {
      id: 'payments',
      title: 'Parents can pay online',
      status: live.length > 0 && test.length === 0 ? 'ok' : 'warn',
      detail:
        live.length > 0
          ? `${names(live)} ${live.length === 1 ? 'is' : 'are'} live.${test.length > 0 ? ` ${names(test)} still ${test.length === 1 ? 'uses' : 'use'} test keys.` : ''} Check that each webhook URL is set in the provider's dashboard.`
          : test.length > 0
            ? `${names(test)} ${test.length === 1 ? 'is' : 'are'} on with test keys: checkout works, but no real money moves.`
            : providers.some((provider) => provider.name === 'simulator')
              ? 'The payment simulator is active: checkout works, but no money moves.'
              : 'Online payment is switched off. Families can only pay by transfer or at the bursary.',
      fix: "Under Online payments, enter live keys for Paystack or Flutterwave (or both) and switch them on, then copy each webhook URL into the provider's dashboard.",
      href: '/admin/payments',
    };
  },
];

export const runLaunchChecks = async (actor: ServiceActor): Promise<LaunchCheck[]> => {
  assertCan(actor, 'setting.read');
  return Promise.all(checks.map((check) => check()));
};
