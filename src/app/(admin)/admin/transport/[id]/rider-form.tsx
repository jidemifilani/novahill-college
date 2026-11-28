'use client';

import { UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

/** Puts a student on a stop. Moving a student from another bus works the same way. */
export const RiderForm = ({
  routeId,
  stops,
}: {
  routeId: string;
  stops: { id: string; name: string }[];
}) => {
  const router = useRouter();
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [stopId, setStopId] = useState(stops[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api.post(`/api/admin/transport/${routeId}/riders`, { admissionNumber, stopId });
      toast.success('Added to the bus');
      setAdmissionNumber('');
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors.length > 0) setFields(failure.byField);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      {error ? (
        <InlineAlert tone="danger" title="Not added">
          {error}
        </InlineAlert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="rider-admission" label="Admission number" error={fields.admissionNumber}>
          <Input
            autoCapitalize="characters"
            value={admissionNumber}
            onChange={(event) => setAdmissionNumber(event.target.value)}
          />
        </Field>
        <Field id="rider-stop" label="Stop" error={fields.stopId}>
          <Select value={stopId} onChange={(event) => setStopId(event.target.value)}>
            {stops.map((stop) => (
              <option key={stop.id} value={stop.id}>
                {stop.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div>
        <Button type="submit" variant="secondary" loading={busy} disabled={stops.length === 0}>
          <UserPlus aria-hidden size={16} strokeWidth={1.75} /> Add rider
        </Button>
      </div>
    </form>
  );
};
