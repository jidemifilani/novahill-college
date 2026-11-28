'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

type Progress = { sent: number; failed: number; remaining: number; done: boolean };

/** Sends, and keeps going in rounds until everyone has it (each round has a time limit). */
export const SendButton = ({
  issueId,
  label,
  audience,
}: {
  issueId: string;
  label: string;
  audience: number;
}) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      for (let round = 0; round < 20; round += 1) {
        const result = await api.post<Progress>(`/api/admin/newsletter/${issueId}/send`, {});
        setProgress(result);
        if (result.done) {
          toast.success(`Newsletter sent to ${result.sent} people`, {
            description: result.failed > 0 ? `${result.failed} could not be delivered.` : undefined,
          });
          break;
        }
      }
      router.refresh();
    } catch (error) {
      toast.error('Sending stopped', {
        description: `${toErrorMessage(error)} Press the button again to carry on; nobody gets it twice.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <ConfirmDialog
        title="Send the newsletter?"
        description={`It goes to ${audience} people straight away and cannot be recalled.`}
        confirmLabel="Send now"
        tone="primary"
        onConfirm={async () => {
          // Close the dialog at once; progress shows next to the button.
          void run();
          return true;
        }}
        trigger={
          <Button loading={busy}>
            <Send aria-hidden size={16} strokeWidth={1.75} /> {label}
          </Button>
        }
      />
      {progress && !progress.done ? (
        <p className="text-muted text-sm" role="status">
          {progress.sent} sent, {progress.remaining} to go…
        </p>
      ) : null}
    </div>
  );
};
