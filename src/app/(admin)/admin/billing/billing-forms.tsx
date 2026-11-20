'use client';

import { FilePlus2, HandCoins } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

type Option = { id: string; name: string };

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

/** Issues the term's invoices for every class, or one. Safe to run twice. */
export const IssueInvoicesForm = ({
  termId,
  classes,
  defaultDue,
}: {
  termId: string;
  classes: Option[];
  defaultDue: string;
}) => {
  const router = useRouter();
  const [classId, setClassId] = useState('');
  const [dueDate, setDueDate] = useState(defaultDue);
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<{ issued: number; skipped: number }>(
        '/api/admin/billing/invoices',
        { termId, classId, dueDate },
      );
      toast.success(
        result.issued === 0 ? 'No new invoices needed' : `${result.issued} invoice(s) issued`,
        {
          description:
            result.skipped > 0
              ? `${result.skipped} student(s) already had an invoice for this term.`
              : undefined,
        },
      );
      router.refresh();
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Invoices not issued">
          {error}
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="issue-class" label="For" error={fields.classId}>
          <Select value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">Every class</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="issue-due" label="Due date" error={fields.dueDate}>
          <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </Field>
      </div>
      <div>
        <Button type="submit" loading={busy}>
          <FilePlus2 aria-hidden size={16} strokeWidth={1.75} /> Issue invoices
        </Button>
      </div>
    </form>
  );
};

/** Records a bank transfer, cash or POS payment and issues a receipt. */
export const RecordPaymentForm = ({
  invoiceId,
  balanceNaira,
  today,
}: {
  invoiceId: string;
  balanceNaira: number;
  today: string;
}) => {
  const router = useRouter();
  const [amount, setAmount] = useState(String(balanceNaira));
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');
  const { busy, error, fields, run } = useSubmit();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api.post<{ receiptNumber: string }>('/api/admin/billing/payments', {
        invoiceId,
        amountNaira: Number(amount),
        method,
        providerReference: reference,
        paidOn,
        note,
      });
      toast.success('Payment recorded', { description: `Receipt ${result.receiptNumber}` });
      router.refresh();
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not recorded">
          {error}
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pay-amount" label="Amount (₦)" error={fields.amountNaira}>
          <Input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
        <Field id="pay-method" label="Method" error={fields.method}>
          <Select value={method} onChange={(event) => setMethod(event.target.value)}>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CASH">Cash</option>
            <option value="POS">POS</option>
          </Select>
        </Field>
        <Field
          id="pay-reference"
          label="Bank or POS reference"
          hint="Optional"
          error={fields.providerReference}
        >
          <Input value={reference} onChange={(event) => setReference(event.target.value)} />
        </Field>
        <Field id="pay-date" label="Paid on" error={fields.paidOn}>
          <Input type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
        </Field>
      </div>
      <Field id="pay-note" label="Note" hint="Optional" error={fields.note}>
        <Input value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div>
        <Button type="submit" loading={busy}>
          <HandCoins aria-hidden size={16} strokeWidth={1.75} /> Record payment
        </Button>
      </div>
    </form>
  );
};

/** Cancels an invoice that has no payments, with a reason for the trail. */
export const VoidInvoiceForm = ({ invoiceId }: { invoiceId: string }) => {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const { busy, error, fields, run } = useSubmit();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.post(`/api/admin/billing/invoices/${invoiceId}/void`, { reason });
      toast.success('Invoice cancelled');
      router.refresh();
    });
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      {error ? (
        <InlineAlert tone="danger" title="Not cancelled">
          {error}
        </InlineAlert>
      ) : null}
      <Field id="void-reason" label="Reason" error={fields.reason}>
        <Input value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <div>
        <Button type="submit" variant="danger" loading={busy}>
          Cancel this invoice
        </Button>
      </div>
    </form>
  );
};
