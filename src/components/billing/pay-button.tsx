'use client';

import { CreditCard } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import type { ProviderName } from '@/lib/payments/providers';

export type PayOption = { name: ProviderName; label: string; mode: 'test' | 'live' };

/**
 * Starts an online checkout and hands the browser to the payment page.
 * The server decides the amount; the button only says which bill. With more
 * than one provider switched on, the payer picks one (Paystack or
 * Flutterwave); with one, it is a single button as before.
 */
export const PayButton = ({
  endpoint,
  body,
  providers,
  children,
  variant = 'primary',
  size = 'md',
}: {
  endpoint: string;
  body: Record<string, unknown>;
  providers: PayOption[];
  children: ReactNode;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}) => {
  const [busy, setBusy] = useState<ProviderName | null>(null);
  const labelId = useId();

  const start = async (provider: ProviderName) => {
    setBusy(provider);
    try {
      const result = await api.post<{ authorizationUrl: string }>(endpoint, { ...body, provider });
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      toast.error('Payment could not start', { description: toErrorMessage(error) });
      setBusy(null);
    }
  };

  const testSuffix = (option: PayOption) =>
    option.mode === 'test' && option.name !== 'simulator' ? ' (test mode)' : '';

  const [only] = providers;
  if (providers.length === 1 && only) {
    return (
      <Button
        variant={variant}
        size={size}
        loading={busy === only.name}
        onClick={() => start(only.name)}
      >
        <CreditCard aria-hidden size={16} strokeWidth={1.75} /> {children}
        {testSuffix(only)}
      </Button>
    );
  }

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5">
      <span id={labelId} className="text-muted text-sm font-medium">
        {children}
      </span>
      <div className="flex flex-wrap gap-2">
        {providers.map((option, index) => (
          <Button
            key={option.name}
            variant={index === 0 ? variant : 'secondary'}
            size={size}
            loading={busy === option.name}
            disabled={busy !== null && busy !== option.name}
            onClick={() => start(option.name)}
          >
            <CreditCard aria-hidden size={16} strokeWidth={1.75} /> Pay with {option.label}
            {testSuffix(option)}
          </Button>
        ))}
      </div>
    </div>
  );
};
