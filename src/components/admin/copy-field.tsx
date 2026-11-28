'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import { toast } from '@/components/ui/toast';

/** A read-only value with a copy button, e.g. a webhook URL to paste into a dashboard. */
export const CopyField = ({ id, label, value }: { id: string; label: string; value: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-fg text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          className="border-line bg-canvas-raised text-fg min-h-11 w-full min-w-0 rounded-md border px-3 font-mono text-sm"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              toast.success('Copied');
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              toast.error('Could not copy', {
                description: 'Select the text and copy it instead.',
              });
            }
          }}
          className="border-line text-fg hover:bg-glass-strong focus-visible:ring-accent inline-flex size-11 shrink-0 items-center justify-center rounded-md border outline-none focus-visible:ring-2"
          aria-label={`Copy ${label}`}
        >
          {copied ? (
            <Check aria-hidden size={20} strokeWidth={1.75} />
          ) : (
            <Copy aria-hidden size={20} strokeWidth={1.75} />
          )}
        </button>
      </div>
    </div>
  );
};
