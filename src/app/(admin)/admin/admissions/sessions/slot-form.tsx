'use client';

import { CalendarPlus, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Switch } from '@/components/ui/form';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

const LEVELS = [
  ['JSS1', 'JSS 1'],
  ['JSS2', 'JSS 2'],
  ['JSS3', 'JSS 3'],
  ['SSS1', 'SSS 1'],
  ['SSS2', 'SSS 2'],
  ['SSS3', 'SSS 3'],
] as const;

export type SlotDefaults = {
  startsAt: string;
  durationMinutes: number;
  location: string;
  capacity: number;
  entryLevels: string[];
  isOpen: boolean;
};

/** Creates or edits an entrance-assessment session parents can book. */
export const SlotDialog = ({ slotId, defaults }: { slotId?: string; defaults: SlotDefaults }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = <K extends keyof SlotDefaults>(key: K, value: SlotDefaults[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      if (slotId) await api.patch(`/api/admin/admissions/slots/${slotId}`, values);
      else await api.post('/api/admin/admissions/slots', values);
      toast.success(slotId ? 'Session updated' : 'Session added', {
        description: values.isOpen ? 'Parents can book it now.' : 'It is closed to new bookings.',
      });
      setOpen(false);
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors.length) setFields(failure.byField);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={slotId ? 'Edit session' : 'Add an assessment session'}
      description="Parents book these from their application page once any application fee is paid."
      trigger={
        slotId ? (
          <Button variant="ghost" size="sm">
            <Pencil aria-hidden size={16} strokeWidth={1.75} /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <CalendarPlus aria-hidden size={16} strokeWidth={1.75} /> Add a session
          </Button>
        )
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {error ? (
          <InlineAlert tone="danger" title="Not saved">
            {error}
          </InlineAlert>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="slot-start" label="Starts" error={fields.startsAt}>
            <Input
              type="datetime-local"
              value={values.startsAt}
              onChange={(event) => set('startsAt', event.target.value)}
            />
          </Field>
          <Field id="slot-duration" label="Length (minutes)" error={fields.durationMinutes}>
            <Input
              type="number"
              value={values.durationMinutes}
              onChange={(event) => set('durationMinutes', Number(event.target.value))}
            />
          </Field>
          <Field id="slot-location" label="Venue" error={fields.location}>
            <Input
              value={values.location}
              onChange={(event) => set('location', event.target.value)}
            />
          </Field>
          <Field id="slot-capacity" label="Places" error={fields.capacity}>
            <Input
              type="number"
              value={values.capacity}
              onChange={(event) => set('capacity', Number(event.target.value))}
            />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-fg mb-1 text-sm font-medium">
            For entry into <span className="text-muted font-normal">(none ticked: any class)</span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {LEVELS.map(([value, label]) => (
              <Checkbox
                key={value}
                id={`slot-level-${value}`}
                label={label}
                checked={values.entryLevels.includes(value)}
                onCheckedChange={(checked) =>
                  set(
                    'entryLevels',
                    checked
                      ? [...values.entryLevels, value]
                      : values.entryLevels.filter((level) => level !== value),
                  )
                }
              />
            ))}
          </div>
        </fieldset>
        <Switch
          id="slot-open"
          checked={values.isOpen}
          onCheckedChange={(checked) => set('isOpen', checked)}
          label="Open for booking"
        />
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            {slotId ? 'Save' : 'Add session'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
