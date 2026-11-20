import type { Metadata } from 'next';

import { ForgotPasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';

export const metadata: Metadata = { title: 'Parent password help', robots: { index: false } };

export default function ParentForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Parents"
      title="Get a new link"
      description="Enter the email the school has for you. We will send a link to choose a password, or a fresh invitation if you have not activated your account yet."
    >
      <ForgotPasswordForm audience="parent" />
    </AuthShell>
  );
}
