'use client';

import { RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Bubble, WhatsAppText } from '@/components/admin/whatsapp/whatsapp-text';
import { Button } from '@/components/ui/button';
import { InlineAlert, Spinner } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { api, toErrorMessage } from '@/lib/client/api';

type Choice = { id: string; title: string; description?: string };
type Line = {
  key: number;
  from: 'me' | 'bot' | 'note';
  text: string;
  author?: 'BOT' | 'AI';
  options?: Choice[];
};
type Answer = {
  replies: { text: string; options: Choice[]; author: 'BOT' | 'AI' }[];
  handover: boolean;
};

const STARTERS = ['Hi', 'How much are the school fees?', 'When is the entrance exam?'];

export const Practice = ({ allowPhone }: { allowPhone: boolean }) => {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextKey = useRef(0);

  useEffect(() => {
    // A long answer opens at its first line; a short one sits at the bottom.
    const box = log.current;
    const newest = box?.querySelector<HTMLElement>('[data-newest]');
    if (box && newest) box.scrollTop = newest.offsetTop - box.offsetTop - 8;
  }, [lines]);

  const add = (items: Omit<Line, 'key'>[]) =>
    setLines((current) => [
      ...current,
      ...items.map((item) => ({ ...item, key: (nextKey.current += 1) })),
    ]);

  const send = async (words: string, optionId: string | null = null) => {
    if (busy || !words.trim()) return;
    setError(null);
    setBusy(true);
    add([{ from: 'me', text: words }]);
    setText('');
    try {
      const answer = await api.post<Answer>('/api/admin/whatsapp/simulate', {
        text: words,
        optionId,
        phone: allowPhone ? phone : '',
      });
      add([
        ...answer.replies.map((reply) => ({ from: 'bot' as const, ...reply })),
        ...(answer.handover
          ? [{ from: 'note' as const, text: 'On WhatsApp, this chat would now wait for staff.' }]
          : []),
      ]);
    } catch (failure) {
      setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  // Nothing is sent until the old chat is gone, or the reset would arrive
  // after the first new message and wipe it.
  const restart = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    setLines([]);
    try {
      await api.delete('/api/admin/whatsapp/simulate');
    } catch (failure) {
      setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(text);
  };

  // Only the newest choices can be tapped, as on a phone.
  const lastBot = lines.findLastIndex((line) => line.from === 'bot');
  // What was just asked, with its answer under it.
  const newest = lines.findLastIndex((line) => line.from === 'me');

  return (
    <div className="grid max-w-5xl gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Card className="flex flex-col gap-4">
        <div
          ref={log}
          role="log"
          aria-label="Practice chat"
          tabIndex={0}
          className="focus-visible:ring-accent flex max-h-[60dvh] min-h-72 flex-col gap-3 overflow-y-auto rounded-md outline-none focus-visible:ring-2"
        >
          {lines.length === 0 ? (
            <p className="text-muted m-auto text-center">
              Say hello, or start with one of the questions beside this chat.
            </p>
          ) : null}
          {lines.map((line, index) => (
            <div
              key={line.key}
              className="flex flex-col"
              {...(index === newest ? { 'data-newest': '' } : {})}
            >
              {line.from === 'note' ? (
                <p className="text-muted text-center text-sm">{line.text}</p>
              ) : (
                <Bubble
                  side={line.from === 'me' ? 'contact' : 'school'}
                  who={
                    line.from === 'me' ? 'You' : line.author === 'AI' ? 'Bot (AI answer)' : 'Bot'
                  }
                >
                  <WhatsAppText>{line.text}</WhatsAppText>
                  {line.options && line.options.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {line.options.map((choice) => (
                        <li key={choice.id}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy || index !== lastBot}
                            onClick={() => void send(choice.title, choice.id)}
                          >
                            {choice.title}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Bubble>
              )}
            </div>
          ))}
          {busy ? (
            <p className="text-muted flex items-center gap-2 self-end text-sm" role="status">
              <Spinner /> The bot is typing…
            </p>
          ) : null}
        </div>
        {error ? (
          <InlineAlert tone="danger" title="That did not work">
            {error}
          </InlineAlert>
        ) : null}
        <form onSubmit={submit} className="flex items-end gap-2">
          <div className="flex-1">
            <Field id="practice-text" label="Your message">
              <Input
                value={text}
                maxLength={1000}
                autoComplete="off"
                onChange={(event) => setText(event.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" disabled={busy || !text.trim()}>
            <Send aria-hidden size={16} strokeWidth={1.75} /> Send
          </Button>
        </form>
      </Card>
      <div className="flex flex-col gap-4">
        <Card as="section" aria-labelledby="try-heading" className="flex flex-col gap-3">
          <h2 id="try-heading" className="text-fg text-lg font-semibold">
            Try asking
          </h2>
          <ul className="flex flex-col gap-2">
            {STARTERS.map((starter) => (
              <li key={starter}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void send(starter)}
                >
                  {starter}
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void restart()}
            >
              <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Start again
            </Button>
          </div>
        </Card>
        {allowPhone ? (
          <Card className="flex flex-col gap-3">
            <Field
              id="practice-phone"
              label="Pretend to write from this phone number"
              hint="Development only, to try the parents’ part. Codes are emailed (printed to the server console) or shown in the parent portal."
            >
              <Input
                value={phone}
                inputMode="tel"
                autoComplete="off"
                onChange={(event) => setPhone(event.target.value)}
              />
            </Field>
          </Card>
        ) : (
          <Card>
            <p className="text-muted text-sm">
              A practice chat has no phone number, so it can never show a family&apos;s details.
              Application status still works with a reference and email address.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
};
