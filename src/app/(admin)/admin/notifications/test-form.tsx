'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

type Result = {
  email?: { status: string; error?: string };
  instant?: { channel: string; status: string };
};

/** Sends one test message, so staff can prove a channel works before relying on it. */
export const TestMessageForm = () => {
  const router = useRouter();
  const [channel, setChannel] = useState('WHATSAPP');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const result = await api.post<Result>('/api/admin/notifications/test', { channel, to });
      const outcome = result.instant ?? result.email;
      if (!outcome) {
        toast.error('Nothing was sent', { description: 'That channel is switched off.' });
      } else if (outcome.status === 'LOGGED') {
        toast.success('Logged, not sent', {
          description:
            'This channel uses the development log transport. Configure it to send for real.',
        });
      } else {
        toast.success('Test message sent');
      }
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.byField.to) setError(failure.byField.to);
      else toast.error('That did not work', { description: toErrorMessage(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="grid items-end gap-3 sm:grid-cols-[10rem_1fr_auto]"
    >
      <Field id="test-channel" label="Channel">
        <Select value={channel} onChange={(event) => setChannel(event.target.value)}>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="SMS">SMS</option>
          <option value="EMAIL">Email</option>
        </Select>
      </Field>
      <Field
        id="test-to"
        label={channel === 'EMAIL' ? 'Email address' : 'Phone number'}
        error={error}
      >
        <Input
          type={channel === 'EMAIL' ? 'email' : 'tel'}
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </Field>
      <Button type="submit" variant="secondary" loading={busy}>
        <Send aria-hidden size={16} strokeWidth={1.75} /> Send test
      </Button>
    </form>
  );
};
