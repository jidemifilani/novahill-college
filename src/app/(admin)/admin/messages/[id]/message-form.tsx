'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import { MESSAGE_STATUS_LABEL } from '@/lib/labels';
import type { MessageStatus } from '@/generated/prisma/enums';

export const MessageForm = ({
  id,
  status,
  note,
}: {
  id: string;
  status: MessageStatus;
  note: string;
}) => {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState<MessageStatus>(status === 'NEW' ? 'READ' : status);
  const [internalNote, setInternalNote] = useState(note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await api.patch(`/api/admin/messages/${id}`, { status: nextStatus, internalNote });
          toast.success(`Marked ${MESSAGE_STATUS_LABEL[nextStatus].toLowerCase()}`);
          router.refresh();
        } catch (caught) {
          setError(toErrorMessage(caught));
        } finally {
          setBusy(false);
        }
      }}
    >
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <Field id="message-status" label="Status">
        <Select
          value={nextStatus}
          onChange={(event) => setNextStatus(event.target.value as MessageStatus)}
        >
          {(Object.keys(MESSAGE_STATUS_LABEL) as MessageStatus[]).map((value) => (
            <option key={value} value={value}>
              {MESSAGE_STATUS_LABEL[value]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        id="message-note"
        label="Internal note"
        hint="Staff only, for example who replied and when."
      >
        <Textarea
          rows={3}
          maxLength={2000}
          value={internalNote}
          onChange={(event) => setInternalNote(event.target.value)}
        />
      </Field>
      <div>
        <Button type="submit" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
};
