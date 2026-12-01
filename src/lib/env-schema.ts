import { z } from 'zod';

/**
 * Server environment schema, with no server-only import so the startup hook
 * (src/instrumentation.ts) can validate it before the first request. Import
 * `serverEnv` from ./env everywhere else.
 */

const booleanish = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', ''])])
  .transform((value) => value === true || value === 'true' || value === '1');

const intFromString = (fallback: number) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined || value === '') return fallback;
      const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    });

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined));

const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_URL: z.url().default('http://localhost:3000'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    AUTH_SECRET: z
      .string()
      .min(32, 'AUTH_SECRET must be at least 32 characters of unguessable randomness'),

    SESSION_IDLE_TIMEOUT_SECONDS: intFromString(60 * 60 * 8),
    SESSION_ABSOLUTE_TIMEOUT_SECONDS: intFromString(60 * 60 * 24 * 7),
    PASSWORD_MIN_LENGTH: intFromString(10),
    BCRYPT_COST: intFromString(12),
    LOGIN_MAX_ATTEMPTS: intFromString(5),
    LOGIN_LOCKOUT_SECONDS: intFromString(900),
    RESET_TOKEN_TTL_MINUTES: intFromString(30),

    MAIL_TRANSPORT: z.enum(['smtp', 'log']).default('log'),
    MAIL_FROM: z.string().default('Novahill College <no-reply@example.com>'),
    SMTP_HOST: optionalString,
    SMTP_PORT: intFromString(587),
    SMTP_SECURE: booleanish.default(false),
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    SCHOOL_NOTIFY_EMAIL: optionalString.pipe(z.email().optional()),

    // Monitoring and alerts (all optional; the launch checklist flags gaps).
    ERROR_WEBHOOK_URL: optionalString.pipe(z.url().optional()),
    ERROR_ALERT_EMAIL: optionalString.pipe(z.email().optional()),
    SECURITY_ALERT_EMAIL: optionalString.pipe(z.email().optional()),
    /** Bearer secret Vercel Cron sends to /api/cron/*. Without it the jobs refuse to run. */
    CRON_SECRET: optionalString.pipe(z.string().min(24).optional()),

    // Two-factor sign-in. "required" makes staff whose role level is at or
    // above MFA_REQUIRED_LEVEL in authority (a lower number) set it up.
    // Unset: required in production, optional elsewhere.
    MFA_ENFORCEMENT: z.enum(['required', 'optional']).optional(),
    MFA_REQUIRED_LEVEL: intFromString(30),

    // Single sign-on for staff (optional, feature-flagged). Accounts are never
    // created by SSO: the verified email must match an existing staff account.
    AUTH_ENTRA_ENABLED: booleanish.default(false),
    ENTRA_TENANT_ID: optionalString,
    ENTRA_CLIENT_ID: optionalString,
    ENTRA_CLIENT_SECRET: optionalString,
    AUTH_GOOGLE_ENABLED: booleanish.default(false),
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    /** Comma-separated email domains SSO may sign in, e.g. novahill.edu.ng. Empty: any. */
    SSO_ALLOWED_DOMAINS: optionalString,

    // WhatsApp (Meta Cloud API) and SMS (Termii). "log" prints messages to the
    // server console. Unset: "log" outside production, "off" in production.
    WHATSAPP_TRANSPORT: z.enum(['cloud', 'log', 'off']).optional(),
    WHATSAPP_TOKEN: optionalString,
    WHATSAPP_PHONE_NUMBER_ID: optionalString,
    WHATSAPP_APP_SECRET: optionalString,
    // v21.0, the version this project started on, is removed by Meta on 21 January 2027.
    WHATSAPP_API_VERSION: z.string().default('v26.0'),
    WHATSAPP_TEMPLATE_LANGUAGE: z.string().default('en'),
    ANTHROPIC_API_KEY: optionalString,
    SMS_TRANSPORT: z.enum(['termii', 'log', 'off']).optional(),
    TERMII_API_KEY: optionalString,
    TERMII_SENDER_ID: optionalString,
    TERMII_BASE_URL: z.url().default('https://api.ng.termii.com'),

    // Online payments. "simulator" is a local stand-in for Paystack that
    // never moves money; it is refused in production. Unset: simulator
    // outside production, off in production until Paystack is configured.
    // Keys entered on the dashboard (Online payments) take priority; these are
    // a fallback for deployments that keep keys in the environment.
    PAYMENTS_PROVIDER: z.enum(['paystack', 'flutterwave', 'simulator', 'off']).optional(),
    PAYSTACK_SECRET_KEY: optionalString,
    FLUTTERWAVE_SECRET_KEY: optionalString,
    FLUTTERWAVE_SECRET_HASH: optionalString,

    // Search engines.
    GOOGLE_SITE_VERIFICATION: optionalString,
    BING_SITE_VERIFICATION: optionalString,

    // Cookieless analytics (recommendation 47). Set the domain to turn it on;
    // the script URL defaults to Plausible's cloud and may point at a
    // self-hosted Plausible instead. No cookie banner is needed.
    PLAUSIBLE_DOMAIN: optionalString,
    PLAUSIBLE_SCRIPT_URL: z.url().startsWith('https://').optional(),
  })
  .superRefine((env, ctx) => {
    // bcrypt below 12 is only acceptable in the test suite (CLAUDE.md: cost >= 12).
    if (env.NODE_ENV !== 'test' && env.BCRYPT_COST < 12) {
      ctx.addIssue({
        code: 'custom',
        path: ['BCRYPT_COST'],
        message: 'BCRYPT_COST must be at least 12',
      });
    }
    if (env.RESET_TOKEN_TTL_MINUTES < 5 || env.RESET_TOKEN_TTL_MINUTES > 30) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESET_TOKEN_TTL_MINUTES'],
        message: 'RESET_TOKEN_TTL_MINUTES must be between 5 and 30',
      });
    }
    if (env.AUTH_ENTRA_ENABLED && (!env.ENTRA_CLIENT_ID || !env.ENTRA_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRA_CLIENT_ID'],
        message: 'AUTH_ENTRA_ENABLED needs ENTRA_CLIENT_ID and ENTRA_CLIENT_SECRET',
      });
    }
    if (env.AUTH_GOOGLE_ENABLED && (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message: 'AUTH_GOOGLE_ENABLED needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET',
      });
    }
    if (
      env.WHATSAPP_TRANSPORT === 'cloud' &&
      (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['WHATSAPP_TOKEN'],
        message: 'WHATSAPP_TRANSPORT=cloud needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID',
      });
    }
    if (env.SMS_TRANSPORT === 'termii' && (!env.TERMII_API_KEY || !env.TERMII_SENDER_ID)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TERMII_API_KEY'],
        message: 'SMS_TRANSPORT=termii needs TERMII_API_KEY and TERMII_SENDER_ID',
      });
    }
    if (env.NODE_ENV === 'production' && env.PAYMENTS_PROVIDER === 'simulator') {
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENTS_PROVIDER'],
        message: 'The payment simulator cannot run in production',
      });
    }
    if (env.LOGIN_MAX_ATTEMPTS < 1 || env.LOGIN_MAX_ATTEMPTS > 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['LOGIN_MAX_ATTEMPTS'],
        message: 'LOGIN_MAX_ATTEMPTS must be between 1 and 10',
      });
    }

    // `next build` runs with NODE_ENV=production but has no SMTP server or
    // public URL; those belong to the deployment. They are enforced at runtime.
    const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';
    if (env.NODE_ENV === 'production' && !isBuildPhase) {
      if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_HOST) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_HOST'],
          message: 'SMTP_HOST is required when MAIL_TRANSPORT=smtp',
        });
      }
      // Browsers accept Secure cookies on http://localhost, so a local production run is allowed.
      const host = new URL(env.APP_URL).hostname;
      if (env.APP_URL.startsWith('http://') && host !== 'localhost' && host !== '127.0.0.1') {
        ctx.addIssue({
          code: 'custom',
          path: ['APP_URL'],
          message: 'APP_URL must use https in production so Secure cookies are accepted',
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export const parseServerEnv = (source: NodeJS.ProcessEnv = process.env): ServerEnv => {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
};
