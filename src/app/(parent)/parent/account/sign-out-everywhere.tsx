'use client';

import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import { clearPrivateCache } from '@/lib/client/offline-cache';

export const SignOutEverywhere = () => {
  const router = useRouter();
  const run = async (): Promise<boolean> => {
    try {
      const { redirectTo } = await api.post<{ redirectTo: string }>(
        '/api/parent/sign-out-everywhere',
      );
      await clearPrivateCache();
      router.replace(redirectTo);
      router.refresh();
      return true;
    } catch (error) {
      toast.error('That did not work', { description: toErrorMessage(error) });
      return false;
    }
  };
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Sign out everywhere</Button>}
      title="Sign out everywhere?"
      description="Every phone and computer signed in to your account, including this one, needs your password again."
      confirmLabel="Sign out everywhere"
      tone="danger"
      onConfirm={run}
    />
  );
};
