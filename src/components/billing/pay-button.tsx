'use client';

import { CreditCard } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

/**
 * Starts an online checkout and hands the browser to the payment page.
 * The server decides the amount; the button only says which bill.
 */
export const PayButton = ({
  endpoint,
  body,
  children,
  variant = 'primary',
  size = 'md',
}: {
  endpoint: string;
  body: Record<string, unknown>;
  children: ReactNode;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}) => {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await api.post<{ authorizationUrl: string }>(endpoint, body);
          window.location.assign(result.authorizationUrl);
        } catch (error) {
          toast.error('Payment could not start', { description: toErrorMessage(error) });
          setBusy(false);
        }
      }}
    >
      <CreditCard aria-hidden size={16} strokeWidth={1.75} /> {children}
    </Button>
  );
};
