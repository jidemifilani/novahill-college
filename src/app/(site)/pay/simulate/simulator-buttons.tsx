'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

/** The simulator's checkout: approve or decline, then back to the school's callback. */
export const SimulatorButtons = ({ reference }: { reference: string }) => {
  const router = useRouter();
  const [busy, setBusy] = useState<'pay' | 'decline' | null>(null);
  const go = async (succeed: boolean) => {
    setBusy(succeed ? 'pay' : 'decline');
    try {
      const result = await api.post<{ redirectTo: string }>('/api/pay/simulate', {
        reference,
        succeed,
      });
      router.replace(result.redirectTo);
    } catch (error) {
      toast.error('The simulator could not finish', { description: toErrorMessage(error) });
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button loading={busy === 'pay'} disabled={busy !== null} onClick={() => void go(true)}>
        Approve payment
      </Button>
      <Button
        variant="secondary"
        loading={busy === 'decline'}
        disabled={busy !== null}
        onClick={() => void go(false)}
      >
        Decline
      </Button>
    </div>
  );
};
