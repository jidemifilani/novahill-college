import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ChangePasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';
import { getCurrentUser } from '@/lib/auth/current-user';
import { serverEnv } from '@/lib/env';

export const metadata: Metadata = { title: 'Set your password', robots: { index: false } };

/** First sign-in (or after an admin reset): the temporary password must be replaced. */
export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/staff/login');
  if (!user.mustChangePassword) redirect('/admin/account');

  return (
    <AuthShell
      eyebrow={`Welcome, ${user.firstName}`}
      title="Choose your own password"
      description="You signed in with a temporary password. Replace it now to continue."
    >
      <ChangePasswordForm
        endpoint="/api/auth/staff/change-password"
        minLength={serverEnv.PASSWORD_MIN_LENGTH}
        redirectTo="/admin"
        personal={[user.email, user.firstName, user.lastName]}
      />
    </AuthShell>
  );
}
