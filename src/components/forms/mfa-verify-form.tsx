'use client';

import { KeyRound, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

/**
 * Second sign-in step for staff with two-factor sign-in. One field, so it
 * skips the form library: loading on the button, the error in an alert,
 * success as a toast and a redirect.
 */
export const MfaVerifyForm = () => {
  const router = useRouter();
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const value = code.trim();
    if (!useRecovery && !/^\d{3}\s?\d{3}$/.test(value)) {
      setError('Enter the 6-digit code shown in your authenticator app.');
      return;
    }
    if (useRecovery && value.replace(/[^A-Za-z0-9]/g, '').length !== 10) {
      setError('Recovery codes look like ABCDE-23456: ten letters and numbers.');
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ redirectTo: string }>('/api/auth/staff/mfa/verify', {
        code: value,
      });
      toast.success('Signed in');
      router.replace(result.redirectTo);
      router.refresh();
    } catch (failure) {
      setCode('');
      setExpired(
        failure instanceof ApiError && failure.status === 401 && /timed out/.test(failure.message),
      );
      setError(toErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {error ? (
        <InlineAlert tone="danger" title="Not signed in yet">
          {error}{' '}
          {expired ? (
            <Link href="/staff/login" className="text-accent-text font-semibold underline">
              Sign in again
            </Link>
          ) : null}
        </InlineAlert>
      ) : null}
      {useRecovery ? (
        <Field
          id="mfa-recovery"
          label="Recovery code"
          hint="One of the ten codes you saved when you set up two-factor sign-in. Each works once."
        >
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
          />
        </Field>
      ) : (
        <Field
          id="mfa-code"
          label="6-digit code"
          hint="Open your authenticator app and enter the code shown for this school."
        >
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^\d ]/g, '').slice(0, 7))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            className="text-center text-2xl tracking-[0.4em] tabular-nums"
            autoFocus
          />
        </Field>
      )}
      <Button type="submit" size="lg" loading={busy} className="w-full">
        <ShieldCheck aria-hidden size={20} strokeWidth={1.75} /> Verify and sign in
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setUseRecovery((value) => !value);
          setCode('');
          setError(null);
        }}
      >
        <KeyRound aria-hidden size={16} strokeWidth={1.75} />
        {useRecovery ? 'Use the authenticator app instead' : 'Lost your phone? Use a recovery code'}
      </Button>
    </form>
  );
};
