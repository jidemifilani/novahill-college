'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

/**
 * A button that performs one API call with all four feedback states:
 * loading on the button, a success toast, an error toast that says what
 * happened, and (via `confirm`) a pause before anything irreversible.
 */

type Method = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export const ApiAction = <T,>({
  endpoint,
  method = 'POST',
  body,
  children,
  success,
  confirm,
  redirectTo,
  onDone,
  variant = 'secondary',
  size = 'sm',
}: {
  endpoint: string;
  method?: Method;
  body?: unknown;
  children: ReactNode;
  success: string;
  confirm?: {
    title: string;
    description: ReactNode;
    confirmLabel: string;
    tone?: 'danger' | 'primary';
  };
  redirectTo?: string;
  onDone?: (result: T) => void;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const run = async (): Promise<boolean> => {
    setBusy(true);
    try {
      const call =
        method === 'DELETE'
          ? api.delete<T>(endpoint)
          : method === 'PATCH'
            ? api.patch<T>(endpoint, body)
            : method === 'PUT'
              ? api.put<T>(endpoint, body)
              : api.post<T>(endpoint, body);
      const result = await call;
      toast.success(success);
      onDone?.(result);
      if (redirectTo) router.push(redirectTo);
      router.refresh();
      return true;
    } catch (error) {
      toast.error('That did not work', { description: toErrorMessage(error) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (confirm) {
    return (
      <ConfirmDialog
        trigger={
          <Button variant={variant} size={size}>
            {children}
          </Button>
        }
        title={confirm.title}
        description={confirm.description}
        confirmLabel={confirm.confirmLabel}
        tone={confirm.tone ?? 'danger'}
        onConfirm={run}
      />
    );
  }

  return (
    <Button variant={variant} size={size} loading={busy} onClick={() => void run()}>
      {children}
    </Button>
  );
};

/** Shows a one-time secret (a temporary password) with a copy button. */
export const SecretReveal = ({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) => (
  <div
    role="status"
    className="border-gold/40 bg-gold-soft flex flex-col gap-2 rounded-md border p-4"
  >
    <p className="text-fg text-sm font-semibold">{label}</p>
    <div className="flex flex-wrap items-center gap-2">
      <code className="bg-canvas text-fg rounded-md px-3 py-2 text-lg font-semibold tracking-wide">
        {value}
      </code>
      <Button
        variant="secondary"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast.success('Copied');
          } catch {
            toast.error('Copy did not work. Please write it down.');
          }
        }}
      >
        Copy
      </Button>
    </div>
    <p className="text-muted text-sm">{note}</p>
  </div>
);
