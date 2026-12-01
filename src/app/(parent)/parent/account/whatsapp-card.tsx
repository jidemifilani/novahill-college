'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

/** A one-time code for the WhatsApp bot, and the switch to end the connection. */
export const WhatsAppCard = ({
  phone,
  chatHref,
  connected,
}: {
  phone: string | null;
  chatHref: string | null;
  connected: { phone: string; until: string } | null;
}) => {
  const router = useRouter();
  const [code, setCode] = useState<{ code: string; minutes: number } | null>(null);
  const [busy, setBusy] = useState<'code' | 'end' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: 'code' | 'end') => {
    setBusy(what);
    setError(null);
    try {
      if (what === 'code') {
        setCode(await api.post<{ code: string; minutes: number }>('/api/parent/whatsapp'));
      } else {
        await api.delete('/api/parent/whatsapp');
        setCode(null);
        toast.success('WhatsApp disconnected');
        router.refresh();
      }
    } catch (failure) {
      setError(toErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">
        Ask the school on WhatsApp for your child&apos;s fees, results, attendance, homework and
        timetable.
      </p>
      {connected ? (
        <InlineAlert tone="success" title="WhatsApp is connected" live={false}>
          {connected.phone}, until {connected.until}.
        </InlineAlert>
      ) : null}
      {error ? (
        <InlineAlert tone="danger" title="That did not work">
          {error}
        </InlineAlert>
      ) : null}
      {phone ? (
        <>
          <div role="status">
            {code ? (
              <div className="glass-strong flex flex-col gap-1 rounded-md p-4">
                <p className="text-muted text-sm">
                  Type this code in the WhatsApp chat within {code.minutes} minutes. Never give it
                  to anyone else.
                </p>
                <p className="text-fg font-mono text-3xl font-semibold tracking-widest">
                  {code.code}
                </p>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button loading={busy === 'code'} onClick={() => void run('code')}>
              Get a WhatsApp code
            </Button>
            {connected ? (
              <Button variant="secondary" loading={busy === 'end'} onClick={() => void run('end')}>
                Disconnect
              </Button>
            ) : null}
          </div>
          <p className="text-muted text-sm">
            {chatHref ? (
              <>
                <a
                  href={chatHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-text underline underline-offset-2"
                >
                  Open the WhatsApp chat
                </a>
                , choose My child, then type the code.{' '}
              </>
            ) : null}
            Write from {phone}, the number on your account.
          </p>
        </>
      ) : (
        <p className="text-fg">
          Add your WhatsApp number under &ldquo;How we reach you&rdquo; first, then come back for a
          code.
        </p>
      )}
    </div>
  );
};
