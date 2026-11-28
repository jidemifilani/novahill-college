import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ConflictError,
  ForbiddenError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { db } from '@/lib/db';
import {
  alumniStats,
  exportAlumni,
  listPublishedStories,
  registerAlumni,
  reviewAlumni,
} from '@/server/alumni-service';
import {
  getJobForPublic,
  listOpenJobs,
  saveJob,
  submitJobApplication,
  updateJobApplication,
} from '@/server/careers-service';
import { updateOperations, DEFAULT_OPERATIONS } from '@/server/operations-service';
import { runRetention } from '@/server/privacy-service';
import {
  getConcern,
  listConcerns,
  submitConcern,
  updateConcern,
} from '@/server/safeguarding-service';
import { SYSTEM_ACTOR } from '@/server/types';

import { createStaff, resetDatabase } from './helpers';

const mail: { to: string; subject: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async (message: { to: string; subject: string; text: string }) => {
    mail.push(message);
  },
}));

const client = (ip = '198.51.100.20') => ({ ipAddress: ip, userAgent: 'vitest', requestId: 'r1' });

const pdf = () =>
  new File(
    [new TextEncoder().encode('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF')],
    'cv.pdf',
    {
      type: 'application/pdf',
    },
  );

const job = (overrides: Record<string, unknown> = {}) => ({
  title: 'Mathematics Teacher',
  department: 'Sciences',
  type: 'FULL_TIME',
  summary: 'Teach JSS and SSS mathematics to classes of thirty.',
  description: 'Plan and teach engaging mathematics lessons across the junior and senior school.',
  requirements: 'B.Sc. (Ed) Mathematics\nTRCN registration',
  salaryNote: '',
  closesOn: '',
  status: 'OPEN',
  ...overrides,
});

const applicationForm = (email = 'ade@example.com', withCv = true) => {
  const form = new FormData();
  form.set('firstName', 'Adebayo');
  form.set('lastName', 'Okonkwo');
  form.set('email', email);
  form.set('phone', '0803 123 4567');
  form.set('qualification', 'B.Sc. (Ed) Mathematics, TRCN registered');
  form.set('experienceYears', '6');
  form.set(
    'coverNote',
    'I have taught mathematics for six years and prepared three WAEC classes with strong results.',
  );
  form.set('consent', 'yes');
  if (withCv) form.set('cv', pdf());
  return form;
};

describe('careers', () => {
  beforeEach(async () => {
    mail.length = 0;
    await resetDatabase();
  });

  it('publishes vacancies and takes applications with a private CV', async () => {
    const { actor } = await createStaff('principal');
    const posted = await saveJob(actor, null, job());
    await saveJob(actor, null, job({ title: 'Old post', closesOn: '2020-01-31' }));
    await saveJob(actor, null, job({ title: 'Draft post', status: 'DRAFT' }));
    expect((await listOpenJobs()).map((row) => row.title)).toEqual(['Mathematics Teacher']);

    const { reference } = await submitJobApplication(posted.slug, applicationForm(), client());
    expect(reference).toMatch(/^JOB-\d{4}-00001$/);
    const application = await db.jobApplication.findFirstOrThrow();
    const cv = await db.storedFile.findUniqueOrThrow({ where: { id: application.cvFileId ?? '' } });
    expect(cv).toMatchObject({
      isPublic: false,
      ownerType: 'JobApplication',
      contentType: 'application/pdf',
    });
    expect(mail.some((m) => m.to === 'ade@example.com' && m.text.includes(reference))).toBe(true);

    await expect(
      submitJobApplication(posted.slug, applicationForm(), client('198.51.100.21')),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      submitJobApplication(
        posted.slug,
        applicationForm('b@example.com', false),
        client('198.51.100.22'),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect((await getJobForPublic('old-post'))?.open).toBe(false);
    await expect(
      submitJobApplication('old-post', applicationForm('c@example.com'), client('198.51.100.23')),
    ).rejects.toBeInstanceOf(PreconditionFailedError);

    await updateJobApplication(actor, application.id, {
      status: 'SHORTLISTED',
      staffNotes: 'Strong',
    });
    expect(
      await db.auditLog.count({
        where: { entityType: 'JobApplication', action: 'STATUS_CHANGED' },
      }),
    ).toBe(1);

    const { actor: teacher } = await createStaff('teacher');
    await expect(saveJob(teacher, null, job())).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('alumni', () => {
  beforeEach(async () => {
    mail.length = 0;
    await resetDatabase();
  });

  const signUp = (overrides: Record<string, unknown> = {}) =>
    registerAlumni(
      {
        firstName: 'Chiamaka',
        lastName: 'Eze',
        email: 'chiamaka@example.com',
        phone: '',
        graduationYear: '2014',
        lastClass: 'SSS 3 Science',
        occupation: 'Doctor',
        city: 'Abuja',
        story:
          'The science teachers here pushed me to study medicine. I now work at a teaching hospital.',
        storyConsent: true,
        offers: ['mentoring', 'talks'],
        contactConsent: true,
        ...overrides,
      },
      client(),
    );

  it('shows a story only once approved, consented to and chosen by staff', async () => {
    await signUp();
    expect(await listPublishedStories()).toEqual([]);
    const { actor } = await createStaff('communications');
    const row = await db.alumniProfile.findFirstOrThrow();
    await reviewAlumni(actor, row.id, { status: 'APPROVED', storyPublished: true });
    const stories = await listPublishedStories();
    expect(stories).toMatchObject([{ name: 'Chiamaka E.', graduationYear: 2014 }]);
    expect(await alumniStats()).toEqual({ members: 1, classes: 1 });
    expect(await exportAlumni(actor)).toHaveLength(1);
  });

  it('never shows a story without consent, and does not let a sign-up overwrite another', async () => {
    await signUp({ storyConsent: false });
    const { actor } = await createStaff('communications');
    const row = await db.alumniProfile.findFirstOrThrow();
    await expect(
      reviewAlumni(actor, row.id, { status: 'APPROVED', storyPublished: true }),
    ).rejects.toBeInstanceOf(ValidationError);

    mail.length = 0;
    await signUp({ firstName: 'Impostor', occupation: 'Changed' });
    expect(await db.alumniProfile.count()).toBe(1);
    expect((await db.alumniProfile.findFirstOrThrow()).occupation).toBe('Doctor');
    expect(mail[0]?.subject).toBe('You are already on our alumni list');

    await expect(signUp({ email: 'x@example.com', contactConsent: false })).rejects.toBeInstanceOf(
      ValidationError,
    );
    const { actor: teacher } = await createStaff('teacher');
    await expect(exportAlumni(teacher)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('safeguarding', () => {
  beforeEach(async () => {
    mail.length = 0;
    await resetDatabase();
  });

  it('keeps anonymous reports anonymous and alerts the lead without the details', async () => {
    const { actor: admin } = await createStaff('super_admin');
    await updateOperations(admin, { ...DEFAULT_OPERATIONS, safeguardingEmail: 'dsl@example.com' });
    const { reference } = await submitConcern(
      {
        reporterRole: 'PARENT',
        anonymous: true,
        reporterName: 'Should not be kept',
        reporterContact: '0803 000 0000',
        aboutName: 'A JSS 2 student',
        concern: 'My child says an older student takes her lunch money every day by the gate.',
        urgent: true,
      },
      client(),
    );
    expect(reference).toMatch(/^SG-\d{4}-00001$/);
    const stored = await db.safeguardingConcern.findFirstOrThrow();
    expect(stored).toMatchObject({ reporterName: null, reporterContact: null, anonymous: true });
    const audit = await db.auditLog.findFirstOrThrow({
      where: { entityType: 'SafeguardingConcern' },
    });
    expect(audit.ipAddress).toBeNull();
    expect(audit.userAgent).toBeNull();
    const alert = mail.find((m) => m.to === 'dsl@example.com');
    expect(alert?.subject).toContain('URGENT');
    expect(alert?.text).not.toContain('lunch money');
  });

  it('needs a way to reply unless anonymous, and only the lead can read', async () => {
    await expect(
      submitConcern(
        {
          reporterRole: 'STAFF',
          anonymous: false,
          concern: 'A concern long enough to be accepted here.',
        },
        client(),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await submitConcern(
      {
        reporterRole: 'STAFF',
        anonymous: false,
        reporterName: 'Mrs Bello',
        reporterContact: 'bello@example.com',
        concern: 'A student told me about something at home that worries me a great deal.',
        urgent: false,
      },
      client(),
    );
    const { actor: comms } = await createStaff('communications');
    await expect(listConcerns(comms, {})).rejects.toBeInstanceOf(ForbiddenError);

    const { actor: principal } = await createStaff('principal');
    const { rows } = await listConcerns(principal, {});
    const opened = await getConcern(principal, rows[0]?.id ?? '');
    expect(opened.reporterContact).toBe('bello@example.com');
    expect(await db.auditLog.count({ where: { action: 'VIEWED' } })).toBe(1);
    await updateConcern(principal, opened.id, {
      status: 'CLOSED',
      actionNotes: 'Spoke to parents.',
    });
    const closed = await db.safeguardingConcern.findUniqueOrThrow({ where: { id: opened.id } });
    expect(closed.closedAt).not.toBeNull();
    const trail = await db.auditLog.findFirstOrThrow({ where: { action: 'STATUS_CHANGED' } });
    expect(JSON.stringify(trail.after)).not.toContain('Spoke to parents');
  });
});

describe('retention of the new records', () => {
  beforeEach(resetDatabase);

  it('removes old unsuccessful job applications and unapproved sign-ups, never concerns', async () => {
    const { actor } = await createStaff('principal');
    const posted = await saveJob(actor, null, job());
    await submitJobApplication(posted.slug, applicationForm(), client());
    await registerAlumni(
      {
        firstName: 'Tunde',
        lastName: 'Ade',
        email: 'tunde@example.com',
        graduationYear: '2010',
        offers: [],
        contactConsent: true,
        storyConsent: false,
      },
      client(),
    );
    await submitConcern(
      {
        reporterRole: 'OTHER',
        anonymous: true,
        concern: 'An old concern that must be kept for good.',
      },
      client(),
    );
    const longAgo = new Date('2020-01-01T00:00:00Z');
    await db.jobApplication.updateMany({ data: { createdAt: longAgo, status: 'REJECTED' } });
    await db.alumniProfile.updateMany({ data: { createdAt: longAgo } });
    await db.safeguardingConcern.updateMany({ data: { createdAt: longAgo } });

    const result = await runRetention(SYSTEM_ACTOR, { scheduled: true });
    expect(result).toMatchObject({ jobApplicationsDeleted: 1, alumniDeleted: 1 });
    expect(await db.storedFile.count({ where: { ownerType: 'JobApplication' } })).toBe(0);
    expect(await db.safeguardingConcern.count()).toBe(1);
  });
});
