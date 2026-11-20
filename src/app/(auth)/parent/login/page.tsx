import type { Metadata } from 'next';
import Link from 'next/link';

import { SignInForm } from '@/components/forms/sign-in-form';
import { AuthShell } from '@/components/site/auth-shell';

export const metadata: Metadata = { title: 'Parent sign in', robots: { index: false } };

export default async function ParentLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell
      eyebrow="Parents"
      title="Sign in to the parent portal"
      description="Report cards, notices and school updates for every child linked to your account."
      footer={
        <>
          No account yet? The school office sets one up when your child enrols. Ask them to{' '}
          <span className="text-fg font-medium">send you an invitation</span>.
        </>
      }
    >
      <SignInForm variant="parent" next={next} />
      <Link
        href="/parent/forgot-password"
        className="text-accent-text inline-flex min-h-11 items-center self-center text-sm font-semibold"
      >
        Forgotten your password, or lost the invitation?
      </Link>
    </AuthShell>
  );
}
