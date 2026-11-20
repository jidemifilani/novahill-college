import type { Metadata } from 'next';
import Link from 'next/link';

import { ResetPasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';
import { buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { serverEnv } from '@/lib/env';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false } };

export default async function ParentResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthShell
      eyebrow="Parents"
      title="Choose a new password"
      description="Choose a new password for the parent portal."
    >
      {token && token.length >= 20 ? (
        <ResetPasswordForm
          token={token}
          minLength={serverEnv.PASSWORD_MIN_LENGTH}
          audience="parent"
          submitLabel="Save and sign in"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <InlineAlert tone="warning" title="This link is incomplete">
            Open the link from your email again, or request a new one.
          </InlineAlert>
          <Link href="/parent/forgot-password" className={buttonClasses('primary', 'md')}>
            Request a new link
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
