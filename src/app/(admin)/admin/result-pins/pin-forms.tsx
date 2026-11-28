'use client';

import { KeyRound, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { CopyField } from '@/components/admin/copy-field';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import type { ResultPinSettings } from '@/lib/validation/result-pins';

/** Loading, field errors and a general error for the small staff forms here. */
const useSubmit = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await job();
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors.length > 0) setFields(failure.byField);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, fields, run };
};

const toWhole = (value: string) => (value.trim() === '' ? Number.NaN : Number(value));

export const PinSettingsForm = ({ initial }: { initial: ResultPinSettings }) => {
  const router = useRouter();
  const [required, setRequired] = useState(initial.required);
  const [price, setPrice] = useState(String(initial.priceNaira));
  const [maxUses, setMaxUses] = useState(String(initial.maxUses));
  const [freeWithFullFees, setFreeWithFullFees] = useState(initial.freeWithFullFees);
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.put('/api/admin/result-pins/settings', {
        required,
        priceNaira: toWhole(price),
        maxUses: toWhole(maxUses),
        freeWithFullFees,
      });
      toast.success('Result PIN settings saved');
      router.refresh();
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <Switch
        id="pins-required"
        checked={required}
        onCheckedChange={setRequired}
        label="Report cards need a result PIN"
        description="When on, a published report card opens in the student and parent portals only once a PIN has been bought or issued for that term. When off, portals show published results freely; the public result checker always needs a PIN."
      />
      <Switch
        id="pins-free-with-fees"
        checked={freeWithFullFees}
        onCheckedChange={setFreeWithFullFees}
        label="Free PIN when the term's fees are paid in full"
        description="The moment a term's invoice is fully paid (online or recorded at the bursary), the student gets that term's PIN at no cost, emailed to the family, and the report card opens in the portals. Families who have not paid in full can still buy a PIN."
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="pins-price"
          label="Price per PIN (₦)"
          hint="0 stops online sales; staff can still issue PINs"
          error={fields.priceNaira}
        >
          <Input
            inputMode="numeric"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
        <Field
          id="pins-uses"
          label="Uses per PIN"
          hint="How many times a PIN opens the result on the checker"
          error={fields.maxUses}
        >
          <Input
            inputMode="numeric"
            value={maxUses}
            onChange={(event) => setMaxUses(event.target.value)}
          />
        </Field>
      </div>
      <div>
        <Button type="submit" loading={busy}>
          <Save aria-hidden size={16} strokeWidth={1.75} /> Save settings
        </Button>
      </div>
    </form>
  );
};

type Issued = {
  serial: string;
  pin: string;
  maxUses: number;
  studentName: string;
  admissionNumber: string;
  termLabel: string;
};

/** A PIN for a cash payment or a replacement. The PIN is shown here once. */
export const IssuePinForm = ({ terms }: { terms: { id: string; label: string }[] }) => {
  const router = useRouter();
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [termId, setTermId] = useState(terms[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [issued, setIssued] = useState<Issued | null>(null);
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<Issued>('/api/admin/result-pins', {
        admissionNumber,
        termId,
        note,
      });
      setIssued(result);
      setAdmissionNumber('');
      setNote('');
      toast.success(`PIN ${result.serial} issued`);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {issued ? (
        <InlineAlert tone="success" title={`PIN for ${issued.studentName}, ${issued.termLabel}`}>
          <div className="mt-3 flex flex-col gap-3">
            <CopyField id="issued-pin" label="Result PIN" value={issued.pin} />
            <p>
              Serial {issued.serial}, admission number {issued.admissionNumber}. Works{' '}
              {issued.maxUses} times. Write it on the bursary slip now: it is not shown again here.
              The report card is already open in the student and parent portals.
            </p>
          </div>
        </InlineAlert>
      ) : null}
      {error ? (
        <InlineAlert tone="danger" title="PIN not issued">
          {error}
        </InlineAlert>
      ) : null}
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id="issue-admission"
            label="Admission number"
            required
            error={fields.admissionNumber}
          >
            <Input
              autoCapitalize="characters"
              autoComplete="off"
              value={admissionNumber}
              onChange={(event) => setAdmissionNumber(event.target.value)}
            />
          </Field>
          <Field id="issue-term" label="Term" required error={fields.termId}>
            <Select value={termId} onChange={(event) => setTermId(event.target.value)}>
              {terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          id="issue-note"
          label="Note"
          hint="Optional, for the audit log: cash receipt number, scholarship, replacement"
          error={fields.note}
        >
          <Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
        </Field>
        <div>
          <Button type="submit" variant="secondary" loading={busy} disabled={terms.length === 0}>
            <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Issue a PIN
          </Button>
        </div>
      </form>
    </div>
  );
};

/** Cancels a PIN with a reason (refund, given to the wrong family, leaked). */
export const RevokePinButton = ({ id, serial }: { id: string; serial: string }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.post(`/api/admin/result-pins/${id}/revoke`, { reason });
      toast.success(`PIN ${serial} cancelled`);
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="ghost" size="sm">
          Cancel PIN
        </Button>
      }
      title={`Cancel PIN ${serial}?`}
      description="It stops working on the result checker straight away. If it was the term's only PIN, the report card locks again in the portals."
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {error ? (
          <InlineAlert tone="danger" title="Not cancelled">
            {error}
          </InlineAlert>
        ) : null}
        <Field id={`revoke-${id}`} label="Reason" required error={fields.reason}>
          <Input value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <div>
          <Button type="submit" variant="danger" loading={busy}>
            Cancel this PIN
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

/** PINs for families who paid in full before free PINs were switched on. */
export const FeesPaidPinsButton = ({ terms }: { terms: { id: string; label: string }[] }) => {
  const router = useRouter();
  const [termId, setTermId] = useState(terms[0]?.id ?? '');
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<{ issued: number; term: string }>(
        '/api/admin/result-pins/fees-paid',
        { termId },
      );
      toast.success(
        result.issued === 0
          ? `Every fully paid student already has a ${result.term} PIN`
          : `${result.issued} free ${result.issued === 1 ? 'PIN' : 'PINs'} sent for ${result.term}`,
      );
      router.refresh();
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="PINs not sent">
          {error}
        </InlineAlert>
      ) : null}
      <Field
        id="fees-paid-term"
        label="Term"
        hint="Students whose invoice for this term is paid in full and who have no PIN yet"
        error={fields.termId}
      >
        <Select value={termId} onChange={(event) => setTermId(event.target.value)}>
          {terms.map((term) => (
            <option key={term.id} value={term.id}>
              {term.label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <Button type="submit" variant="secondary" loading={busy} disabled={terms.length === 0}>
          <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Send free PINs
        </Button>
      </div>
    </form>
  );
};
