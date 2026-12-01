import type { Metadata } from 'next';

import { ForgotPasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';
import { EmailOff } from '@/components/site/email-off';
import { mailDelivers } from '@/lib/mailer';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Staff"
      title="Reset your password"
      description="Enter your work email and we will send a link to choose a new password."
    >
      {mailDelivers() ? (
        <ForgotPasswordForm />
      ) : (
        <EmailOff>We cannot email a link to choose a password at the moment.</EmailOff>
      )}
    </AuthShell>
  );
}
