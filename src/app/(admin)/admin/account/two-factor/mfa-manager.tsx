'use client';

import { Copy, Download, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

type Status = {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
  required: boolean;
};

type Stage =
  | { name: 'idle' }
  | { name: 'scan'; secret: string; qrDataUri: string }
  | { name: 'codes'; codes: string[] }
  | { name: 'regenerate' }
  | { name: 'disable' };

const CodeInput = ({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
}) => (
  <Field id="mfa-manage-code" label="6-digit code from the app" error={error}>
    <Input
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/[^\d ]/g, '').slice(0, 7))}
      inputMode="numeric"
      autoComplete="one-time-code"
      className="max-w-48 text-center text-xl tracking-[0.3em] tabular-nums"
    />
  </Field>
);

/** Set-up, recovery codes and the off switch for two-factor sign-in. */
export const MfaManager = ({ status, email }: { status: Status; email: string }) => {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ name: 'idle' });
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fail = (failure: unknown) => {
    setFieldErrors(failure instanceof ApiError ? failure.byField : {});
    setError(
      failure instanceof ApiError && failure.fieldErrors.length > 0
        ? null
        : toErrorMessage(failure),
    );
  };

  const reset = (next: Stage = { name: 'idle' }) => {
    setStage(next);
    setCode('');
    setPassword('');
    setError(null);
    setFieldErrors({});
  };

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await job();
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  };

  const startSetup = () =>
    run(async () => {
      const result = await api.post<{ secret: string; qrDataUri: string }>(
        '/api/auth/staff/mfa/setup',
      );
      reset({ name: 'scan', ...result });
    });

  const confirm = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<{ recoveryCodes: string[] }>('/api/auth/staff/mfa/confirm', {
        code,
      });
      toast.success('Two-factor sign-in is on');
      reset({ name: 'codes', codes: result.recoveryCodes });
    });
  };

  const regenerate = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<{ recoveryCodes: string[] }>(
        '/api/auth/staff/mfa/recovery-codes',
        { code },
      );
      toast.success('New recovery codes made', { description: 'The old ones no longer work.' });
      reset({ name: 'codes', codes: result.recoveryCodes });
    });
  };

  const disable = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.post('/api/auth/staff/mfa/disable', { password, code });
      toast.success('Two-factor sign-in is off');
      reset();
      router.refresh();
    });
  };

  const download = (codes: string[]) => {
    const text = [
      `Recovery codes for ${email}`,
      'Each code works once, in place of the 6-digit code. Keep them somewhere safe.',
      '',
      ...codes,
      '',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'staff-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const alert = error ? (
    <InlineAlert tone="danger" title="That did not work">
      {error}
    </InlineAlert>
  ) : null;

  if (stage.name === 'scan') {
    return (
      <form onSubmit={confirm} className="flex flex-col gap-5" noValidate>
        {alert}
        <ol className="text-muted flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>
            Install an authenticator app on your phone, such as Google Authenticator or Microsoft
            Authenticator.
          </li>
          <li>In the app, add an account and scan this QR code.</li>
          <li>Type the 6-digit code the app shows.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-6">
          {/* A plain image: the QR code must stay black on white to scan. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={stage.qrDataUri}
            alt="QR code for your authenticator app"
            width={192}
            height={192}
            className="rounded-md bg-white p-2"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-muted text-sm">Cannot scan? Type this key into the app:</p>
            <code className="bg-canvas text-fg rounded-md px-3 py-2 font-semibold tracking-wide break-all">
              {stage.secret}
            </code>
          </div>
        </div>
        <CodeInput value={code} onChange={setCode} error={fieldErrors.code} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy}>
            <ShieldCheck aria-hidden size={16} strokeWidth={1.75} /> Turn on
          </Button>
          <Button type="button" variant="ghost" onClick={() => reset()}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (stage.name === 'codes') {
    return (
      <div className="flex flex-col gap-4" role="status">
        <InlineAlert tone="success" title="Save your recovery codes now" live={false}>
          If you lose your phone, each code signs you in once. They will not be shown again.
        </InlineAlert>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {stage.codes.map((recovery) => (
            <li
              key={recovery}
              className="bg-canvas text-fg rounded-md px-2 py-1.5 text-center font-mono text-sm font-semibold"
            >
              {recovery}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => download(stage.codes)}>
            <Download aria-hidden size={16} strokeWidth={1.75} /> Download
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(stage.codes.join('\n'));
                toast.success('Copied');
              } catch {
                toast.error('Copy did not work. Download them instead.');
              }
            }}
          >
            <Copy aria-hidden size={16} strokeWidth={1.75} /> Copy
          </Button>
          <Button
            onClick={() => {
              reset();
              router.refresh();
            }}
          >
            I have saved them
          </Button>
        </div>
      </div>
    );
  }

  if (stage.name === 'regenerate') {
    return (
      <form onSubmit={regenerate} className="flex flex-col gap-4" noValidate>
        {alert}
        <p className="text-muted text-sm">
          New codes replace every old one. Enter a current code to confirm.
        </p>
        <CodeInput value={code} onChange={setCode} error={fieldErrors.code} />
        <div className="flex gap-2">
          <Button type="submit" loading={busy}>
            Make new codes
          </Button>
          <Button type="button" variant="ghost" onClick={() => reset()}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (stage.name === 'disable') {
    return (
      <form onSubmit={disable} className="flex flex-col gap-4" noValidate>
        {alert}
        <Field id="mfa-disable-password" label="Your password" error={fieldErrors.password}>
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <CodeInput value={code} onChange={setCode} error={fieldErrors.code} />
        <div className="flex gap-2">
          <Button type="submit" variant="danger" loading={busy}>
            Turn off two-factor sign-in
          </Button>
          <Button type="button" variant="ghost" onClick={() => reset()}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {alert}
      {status.enabled ? (
        <>
          <p className="text-muted text-sm">
            {status.recoveryCodesLeft} recovery code{status.recoveryCodesLeft === 1 ? '' : 's'}{' '}
            left.
            {status.recoveryCodesLeft <= 3 ? ' Make new ones before you run out.' : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={startSetup}>
              <Smartphone aria-hidden size={16} strokeWidth={1.75} /> Move to a new phone
            </Button>
            <Button variant="secondary" onClick={() => reset({ name: 'regenerate' })}>
              <KeyRound aria-hidden size={16} strokeWidth={1.75} /> New recovery codes
            </Button>
            {status.required ? null : (
              <Button variant="ghost" onClick={() => reset({ name: 'disable' })}>
                Turn off
              </Button>
            )}
          </div>
        </>
      ) : (
        <div>
          <Button loading={busy} onClick={startSetup}>
            <ShieldCheck aria-hidden size={16} strokeWidth={1.75} /> Set up two-factor sign-in
          </Button>
        </div>
      )}
    </div>
  );
};
