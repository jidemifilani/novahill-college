import type { Metadata } from 'next';

import { ChangePasswordForm } from '@/components/forms/password-forms';
import { InlineAlert } from '@/components/ui/feedback';
import { Card, Eyebrow } from '@/components/ui/surface';
import { requireStudentPage } from '@/lib/auth/guards';
import { serverEnv } from '@/lib/env';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };

export default async function PortalAccountPage() {
  const student = await requireStudentPage({ allowPasswordChange: true });

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Eyebrow>My account</Eyebrow>
        <h1 className="text-headline text-fg">
          {student.mustChangePassword ? 'Choose your own password' : 'Account and password'}
        </h1>
      </div>
      {student.mustChangePassword ? (
        <InlineAlert tone="info" title="One more step" live={false}>
          You signed in with a temporary password from the school. Choose your own password to open
          the portal. Do not share it with anyone.
        </InlineAlert>
      ) : null}
      <Card>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-subtle text-sm">Name</dt>
            <dd className="text-fg font-medium">{student.fullName}</dd>
          </div>
          <div>
            <dt className="text-subtle text-sm">Admission number</dt>
            <dd className="text-fg font-medium">{student.admissionNumber}</dd>
          </div>
          <div>
            <dt className="text-subtle text-sm">Class</dt>
            <dd className="text-fg font-medium">{student.className ?? 'Not assigned'}</dd>
          </div>
        </dl>
        <p className="text-subtle mt-4 text-sm">
          Something wrong here? Tell your form teacher so the school office can correct it.
        </p>
      </Card>
      <Card>
        <h2 className="text-fg mb-4 text-lg font-semibold">Change password</h2>
        <ChangePasswordForm
          endpoint="/api/auth/student/change-password"
          minLength={serverEnv.PASSWORD_MIN_LENGTH}
          {...(student.mustChangePassword ? { redirectTo: '/portal' } : {})}
          personal={[
            student.admissionNumber.replace(/\//g, ''),
            student.firstName,
            student.lastName,
          ]}
        />
      </Card>
    </div>
  );
}
