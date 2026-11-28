'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { api, toErrorMessage } from '@/lib/client/api';

/**
 * Confirms or unsubscribes from a signed email link. The link only opens
 * this page; the change needs the button, so a mail scanner that follows
 * links cannot subscribe or unsubscribe anyone.
 */
export const LinkAction = ({
  endpoint,
  e,
  t,
  label,
  done,
}: {
  endpoint: string;
  e: string;
  t: string;
  label: string;
  done: { title: string; body: string };
}) => {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (state === 'done') {
    return (
      <div className="rise-in flex flex-col items-center gap-3 py-4 text-center" role="status">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">{done.title}</p>
        <p className="text-muted max-w-md">{done.body}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="That did not work">
          {error}
        </InlineAlert>
      ) : null}
      <div>
        <Button
          loading={state === 'busy'}
          onClick={async () => {
            setState('busy');
            setError(null);
            try {
              await api.post(endpoint, { e, t });
              setState('done');
            } catch (failure) {
              setError(toErrorMessage(failure));
              setState('idle');
            }
          }}
        >
          {label}
        </Button>
      </div>
    </div>
  );
};
