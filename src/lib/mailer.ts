import 'server-only';

import nodemailer, { type Transporter } from 'nodemailer';

import { getSiteTheme } from '@/server/site-settings';

import { isProduction, serverEnv } from './env';
import { logger } from './logger';
import { DEFAULT_SITE_THEME, themeMailColours, type MailColours } from './site-theme/theme';

/**
 * Outbound email. `smtp` delivers for real. `log` prints the message to the
 * server console for local development (that is how you collect a reset link)
 * and refuses to run in production.
 */

export type MailMessage = { to: string; subject: string; text: string; html?: string };

let transporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  transporter ??= nodemailer.createTransport({
    host: serverEnv.SMTP_HOST,
    port: serverEnv.SMTP_PORT,
    secure: serverEnv.SMTP_SECURE,
    auth:
      serverEnv.SMTP_USER && serverEnv.SMTP_PASSWORD
        ? { user: serverEnv.SMTP_USER, pass: serverEnv.SMTP_PASSWORD }
        : undefined,
  });
  return transporter;
};

/**
 * The emails below name their colours; the site theme fills them in as a
 * message leaves, so every email matches the website without every caller
 * having to know the theme.
 */
const colour = (name: keyof MailColours) => `[[mail:${name}]]`;

export const paintMail = (html: string, colours: MailColours): string =>
  html.replace(/\[\[mail:([a-zA-Z]+)\]\]/g, (marker, name: string) =>
    Object.hasOwn(colours, name) ? colours[name as keyof MailColours] : marker,
  );

const painted = async (message: MailMessage): Promise<MailMessage> => {
  if (!message.html) return message;
  // Colours are never a reason not to send.
  const theme = await getSiteTheme().catch(() => DEFAULT_SITE_THEME);
  return { ...message, html: paintMail(message.html, themeMailColours(theme)) };
};

export const sendMail = async (message: MailMessage): Promise<void> => {
  if (serverEnv.MAIL_TRANSPORT === 'log') {
    if (isProduction) {
      logger.error('MAIL_TRANSPORT=log discards mail in production; message not sent', {
        to: message.to,
      });
      return;
    }
    logger.info('Outbound email (log transport)', {
      to: message.to,
      subject: message.subject,
      body: message.text,
    });
    return;
  }

  try {
    await getTransporter().sendMail({ from: serverEnv.MAIL_FROM, ...(await painted(message)) });
    logger.info('Email sent', { to: message.to, subject: message.subject });
  } catch (error) {
    // A failed email must not undo the action that triggered it.
    logger.error('Email delivery failed', { to: message.to, subject: message.subject, error });
  }
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const layout = (school: string, heading: string, bodyHtml: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:24px;background:${colour('page')};font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;color:${colour('text')}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:${colour('card')};border-radius:16px;border:1px solid ${colour('line')}">
    <tr><td style="padding:28px 28px 8px">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${colour('muted')}">${escapeHtml(school)}</p>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3">${escapeHtml(heading)}</h1>
      ${bodyHtml}
    </td></tr>
    <tr><td style="padding:8px 28px 28px;color:${colour('muted')};font-size:12px;line-height:1.6">
      If you did not expect this email you can safely ignore it.
    </td></tr>
  </table>
</body></html>`;

const paragraph = (text: string) =>
  `<p style="margin:0 0 12px;line-height:1.6">${escapeHtml(text)}</p>`;

const button = (href: string, label: string): string =>
  `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:${colour('button')};color:${colour('buttonText')};text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">${escapeHtml(label)}</a></p>`;

export const passwordResetEmail = (
  school: string,
  name: string,
  url: string,
  minutes: number,
): Omit<MailMessage, 'to'> => ({
  subject: 'Reset your staff password',
  text: [
    `Hello ${name},`,
    '',
    'We received a request to reset your staff password. Open this link to choose a new one:',
    url,
    '',
    `The link works once and expires in ${minutes} minutes. If you did not ask for this, your password is unchanged.`,
  ].join('\n'),
  html: layout(
    school,
    'Reset your password',
    `${paragraph(`Hello ${name},`)}${paragraph('We received a request to reset your staff password. Use the button below to choose a new one.')}${button(url, 'Choose a new password')}${paragraph(`The link works once and expires in ${minutes} minutes.`)}`,
  ),
});

export const applicationReceivedEmail = (
  school: string,
  guardian: string,
  applicant: string,
  reference: string,
  statusUrl: string,
): Omit<MailMessage, 'to'> => ({
  subject: `Application received: ${reference}`,
  text: [
    `Dear ${guardian},`,
    '',
    `Thank you for applying to ${school} for ${applicant}. Your application reference is ${reference}.`,
    'Keep this reference. You can check progress at any time here:',
    statusUrl,
    '',
    'The admissions team will be in touch about the entrance assessment.',
  ].join('\n'),
  html: layout(
    school,
    'We have received your application',
    `${paragraph(`Dear ${guardian},`)}${paragraph(`Thank you for applying for ${applicant}. Your application reference is:`)}<p style="margin:0 0 12px;font-size:22px;font-weight:700;letter-spacing:.04em">${escapeHtml(reference)}</p>${paragraph('Keep this reference. You can check progress at any time.')}${button(statusUrl, 'Check application status')}`,
  ),
});

export const applicationStatusEmail = (
  school: string,
  guardian: string,
  reference: string,
  statusLabel: string,
  guidance: string,
  statusUrl: string,
): Omit<MailMessage, 'to'> => ({
  subject: `Application ${reference}: ${statusLabel}`,
  text: [
    `Dear ${guardian},`,
    '',
    `Application ${reference} is now: ${statusLabel}.`,
    guidance,
    '',
    statusUrl,
  ].join('\n'),
  html: layout(
    school,
    `Application update: ${statusLabel}`,
    `${paragraph(`Dear ${guardian},`)}${paragraph(`Application ${reference} is now: ${statusLabel}.`)}${paragraph(guidance)}${button(statusUrl, 'View application status')}`,
  ),
});

export const staffNoticeEmail = (
  school: string,
  subject: string,
  lines: string[],
): Omit<MailMessage, 'to'> => ({
  subject,
  text: lines.join('\n'),
  html: layout(school, subject, lines.map(paragraph).join('')),
});

export const staffWelcomeEmail = (
  school: string,
  name: string,
  loginUrl: string,
  password: string,
): Omit<MailMessage, 'to'> => ({
  subject: `Your ${school} staff account`,
  text: [
    `Hello ${name},`,
    '',
    `A staff account has been created for you. Sign in at ${loginUrl}`,
    `Temporary password: ${password}`,
    '',
    'You will choose your own password the first time you sign in.',
  ].join('\n'),
  html: layout(
    school,
    'Your staff account is ready',
    `${paragraph(`Hello ${name},`)}${paragraph('A staff account has been created for you. You will choose your own password the first time you sign in.')}<p style="margin:0 0 12px">Temporary password: <code style="background:${colour('page')};padding:3px 7px;border-radius:6px">${escapeHtml(password)}</code></p>${button(loginUrl, 'Sign in')}`,
  ),
});

/**
 * Whether email really goes out. False on a live site with no mail server set
 * up, where pages must not promise one. Development prints mail to the
 * console, which counts.
 */
export const mailDelivers = () => serverEnv.MAIL_TRANSPORT === 'smtp' || !isProduction;

/**
 * Like sendMail, but says how the message went and throws when delivery
 * fails, so the notification log can record the truth.
 */
export const sendMailOrThrow = async (message: MailMessage): Promise<'log' | 'smtp'> => {
  if (serverEnv.MAIL_TRANSPORT === 'log') {
    if (isProduction) throw new Error('MAIL_TRANSPORT=log cannot deliver mail in production');
    logger.info('Outbound email (log transport)', {
      to: message.to,
      subject: message.subject,
      body: message.text,
    });
    return 'log';
  }
  await getTransporter().sendMail({ from: serverEnv.MAIL_FROM, ...(await painted(message)) });
  return 'smtp';
};

/** A plain branded email: heading, paragraphs and an optional button. */
export const genericEmail = (
  school: string,
  heading: string,
  lines: string[],
  action?: { url: string; label: string },
): Omit<MailMessage, 'to'> => ({
  subject: heading,
  text: [...lines, ...(action?.url ? ['', `${action.label}: ${action.url}`] : [])].join('\n'),
  html: layout(
    school,
    heading,
    `${lines.map(paragraph).join('')}${action?.url ? button(action.url, action.label) : ''}`,
  ),
});

/** The termly newsletter: an introduction, then a card per news post, then the way out. */
export const newsletterEmail = (
  school: string,
  issue: {
    subject: string;
    intro: string;
    posts: { title: string; excerpt: string; url: string; date: string }[];
    unsubscribeUrl: string;
  },
): Omit<MailMessage, 'to'> => {
  const paragraphs = issue.intro
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
  const posts = issue.posts
    .map(
      (post) =>
        `<div style="margin:0 0 16px;padding:16px;border:1px solid ${colour('line')};border-radius:12px">` +
        `<p style="margin:0 0 4px;font-size:12px;color:${colour('muted')}">${escapeHtml(post.date)}</p>` +
        `<p style="margin:0 0 8px;font-size:16px;font-weight:600"><a href="${escapeHtml(post.url)}" style="color:${colour('link')};text-decoration:none">${escapeHtml(post.title)}</a></p>` +
        `<p style="margin:0;line-height:1.6">${escapeHtml(post.excerpt)}</p></div>`,
    )
    .join('');
  const footer = `<p style="margin:24px 0 0;font-size:12px;color:${colour('muted')}">You receive this newsletter from ${escapeHtml(school)}. <a href="${escapeHtml(issue.unsubscribeUrl)}" style="color:${colour('muted')}">Unsubscribe</a> at any time.</p>`;
  return {
    subject: issue.subject,
    text: [
      ...paragraphs,
      '',
      ...issue.posts.flatMap((post) => [
        `${post.title} (${post.date})`,
        post.excerpt,
        post.url,
        '',
      ]),
      `Unsubscribe: ${issue.unsubscribeUrl}`,
    ].join('\n'),
    html: layout(school, issue.subject, `${paragraphs.map(paragraph).join('')}${posts}${footer}`),
  };
};
