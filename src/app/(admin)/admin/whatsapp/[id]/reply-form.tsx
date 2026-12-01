'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';

/** A reply typed by staff. Sending one takes the chat over from the bot. */
export const ReplyForm = ({ id, until }: { id: string; until: string }) => {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setFieldError(undefined);
    if (!text.trim()) {
      setFieldError('Type a reply.');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/admin/whatsapp/chats/${id}/reply`, { text });
      setText('');
      toast.success('Reply sent');
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.byField.text) setFieldError(failure.byField.text);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not sent">
          {error}
        </InlineAlert>
      ) : null}
      <Field
        id="whatsapp-reply"
        label="Your reply"
        hint={`The bot stays quiet after you reply. WhatsApp accepts replies until ${until}.`}
        error={fieldError}
      >
        <Textarea
          rows={5}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <div>
        <Button type="submit" loading={busy}>
          <Send aria-hidden size={16} strokeWidth={1.75} /> Send reply
        </Button>
      </div>
    </form>
  );
};
