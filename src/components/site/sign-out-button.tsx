'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import { clearPrivateCache } from '@/lib/client/offline-cache';

export const SignOutButton = ({
  endpoint,
  compact = false,
}: {
  endpoint: string;
  compact?: boolean;
}) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    try {
      const result = await api.post<{ redirectTo: string }>(endpoint);
      await clearPrivateCache();
      router.replace(result.redirectTo);
      router.refresh();
    } catch (error) {
      toast.error('Sign out did not complete', { description: toErrorMessage(error) });
      setBusy(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size={compact ? 'icon' : 'sm'}
      onClick={signOut}
      loading={busy}
      aria-label={compact ? 'Sign out' : undefined}
    >
      {busy ? null : <LogOut aria-hidden size={compact ? 20 : 16} strokeWidth={1.75} />}
      {compact ? null : 'Sign out'}
    </Button>
  );
};
