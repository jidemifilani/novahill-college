'use client';

import { ArrowRight, Mic, MicOff, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog-impl';
import { PALETTE_ENTRIES, type PaletteEntry } from '@/content/site';
import { cn } from '@/lib/utils';

/**
 * Command palette dialog, loaded on demand by ./command-palette (the trigger),
 * so its code is not part of every page's first download. Ctrl/Cmd+K or the search button. Typed search is always
 * available; voice search (Web Speech API) is a progressive enhancement behind
 * NEXT_PUBLIC_FEATURE_VOICE and only appears when the browser supports it.
 * Results are destinations only: choosing one navigates, nothing else happens.
 *
 * Keyboard: arrows move, Enter opens, Escape closes (Radix Dialog).
 */

type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};

const getRecognition = (): (new () => SpeechRecognitionLike) | null => {
  if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_FEATURE_VOICE !== 'true')
    return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

// Browser capability never changes during a visit, so there is nothing to subscribe to.
const noopSubscribe = () => () => undefined;

const score = (entry: PaletteEntry, query: string): number => {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const haystack = `${entry.label} ${entry.hint} ${entry.keywords}`.toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  let total = 0;
  for (const word of words) {
    if (entry.label.toLowerCase().includes(word)) total += 3;
    else if (haystack.includes(word)) total += 1;
    else return 0;
  }
  return total;
};

export default function PaletteDialog({
  open,
  onOpenChange: setOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const voiceSupported = useSyncExternalStore(
    noopSubscribe,
    () => getRecognition() !== null,
    () => false,
  );
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const listId = useId();

  const results = useMemo(
    () =>
      PALETTE_ENTRIES.map((entry) => ({ entry, score: score(entry, query) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((item) => item.entry),
    [query],
  );

  const go = useCallback(
    (entry: PaletteEntry | undefined) => {
      if (!entry) return;
      setOpen(false);
      setQuery('');
      router.push(entry.href);
    },
    [router, setOpen],
  );

  const stopListening = () => {
    recognition.current?.stop();
    setListening(false);
  };

  const startListening = () => {
    const Recognition = getRecognition();
    if (!Recognition) return;
    const instance = new Recognition();
    instance.lang = 'en-NG';
    instance.interimResults = false;
    instance.maxAlternatives = 1;
    instance.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      setQuery(transcript);
      setActive(0);
      setVoiceMessage(
        transcript ? `Heard: “${transcript}”` : 'We did not catch that. Try again or type instead.',
      );
    };
    instance.onerror = (event) => {
      setVoiceMessage(
        event.error === 'not-allowed'
          ? 'Microphone access is blocked. Allow it in your browser settings, or type instead.'
          : 'Voice search stopped. Try again or type instead.',
      );
      setListening(false);
    };
    instance.onend = () => setListening(false);
    recognition.current = instance;
    setVoiceMessage('Listening… say where you want to go, like “school fees”.');
    setListening(true);
    instance.start();
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      stopListening();
      setVoiceMessage(null);
      setQuery('');
      setActive(0);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Where would you like to go?"
      className="max-w-xl"
    >
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="text-subtle pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
          />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
            aria-label="Search pages"
            placeholder="Try “fees”, “apply” or “results”"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((value) => Math.min(results.length - 1, value + 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((value) => Math.max(0, value - 1));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                go(results[active]);
              }
            }}
            className="border-line-strong bg-canvas-raised text-fg placeholder:text-subtle focus-visible:border-accent focus-visible:ring-accent/40 min-h-12 w-full rounded-md border pr-3 pl-11 text-base outline-none focus-visible:ring-2"
          />
        </div>
        {voiceSupported ? (
          <Button
            variant={listening ? 'danger' : 'secondary'}
            size="icon"
            aria-label={listening ? 'Stop voice search' : 'Search by voice'}
            aria-pressed={listening}
            onClick={listening ? stopListening : startListening}
          >
            {listening ? (
              <MicOff aria-hidden size={20} strokeWidth={1.75} />
            ) : (
              <Mic aria-hidden size={20} strokeWidth={1.75} />
            )}
          </Button>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="text-muted mt-2 min-h-5 text-sm">
        {voiceMessage}
      </p>

      <ul
        id={listId}
        role="listbox"
        aria-label="Pages"
        className="mt-2 flex max-h-[50dvh] flex-col gap-1 overflow-y-auto"
      >
        {results.length === 0 ? (
          <li className="text-muted px-3 py-6 text-center text-sm">
            Nothing matches “{query}”. Try a shorter word, or open the{' '}
            <button
              type="button"
              className="text-accent-text cursor-pointer underline"
              onClick={() => go(PALETTE_ENTRIES.find((e) => e.href === '/contact'))}
            >
              contact page
            </button>
            .
          </li>
        ) : (
          results.map((entry, index) => (
            <li
              key={entry.href}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => go(entry)}
              className={cn(
                'flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 transition-colors duration-150',
                index === active ? 'bg-accent-soft' : 'hover:bg-glass-strong',
              )}
            >
              <span className="flex flex-col">
                <span className="text-fg text-sm font-semibold">{entry.label}</span>
                <span className="text-subtle text-xs">{entry.hint}</span>
              </span>
              <ArrowRight
                aria-hidden
                size={16}
                strokeWidth={1.75}
                className={index === active ? 'text-accent-text' : 'text-subtle'}
              />
            </li>
          ))
        )}
      </ul>
    </Dialog>
  );
}
