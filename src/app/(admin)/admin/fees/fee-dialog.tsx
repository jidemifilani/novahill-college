'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { Pencil, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { FEE_FREQUENCY_LABEL, FEE_GROUP_LABEL } from '@/lib/labels';
import { FEE_FREQUENCY_VALUES, FEE_GROUP_VALUES } from '@/lib/validation/values';
import type { FeeItemInput, FeeItemOutput } from '@/lib/validation/admin';

export const FeeDialog = ({ feeId, defaults }: { feeId?: string; defaults: FeeItemInput }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<FeeItemInput, unknown, FeeItemOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.feeItemSchema),
    ),
    defaultValues: defaults,
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const { register, control, formState } = form;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      if (feeId) await api.patch(`/api/admin/fees/${feeId}`, values);
      else await api.post('/api/admin/fees', values);
      toast.success(feeId ? 'Fee updated on the website' : 'Fee added to the schedule');
      setOpen(false);
      if (!feeId) form.reset(defaults);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={feeId ? 'Edit fee' : 'Add a fee'}
      description="Shown on the admissions page in naira."
      trigger={
        feeId ? (
          <Button variant="ghost" size="sm">
            <Pencil aria-hidden size={16} strokeWidth={1.75} /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <Plus aria-hidden size={16} strokeWidth={1.75} /> Add fee
          </Button>
        )
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
            {formError}
          </InlineAlert>
        ) : null}
        <Field id="fee-label" label="Name" required error={formState.errors.label?.message}>
          <Input {...register('label')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="fee-amount"
            label="Amount (₦)"
            required
            hint="For example 85,000"
            error={formState.errors.amount?.message}
          >
            <Input inputMode="decimal" {...register('amount')} />
          </Field>
          <Field id="fee-frequency" label="Charged" error={formState.errors.frequency?.message}>
            <Select {...register('frequency')}>
              {FEE_FREQUENCY_VALUES.map((value) => (
                <option key={value} value={value}>
                  {FEE_FREQUENCY_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fee-group" label="Applies to" error={formState.errors.group?.message}>
            <Select {...register('group')}>
              {FEE_GROUP_VALUES.map((value) => (
                <option key={value} value={value}>
                  {FEE_GROUP_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="fee-order"
            label="Order"
            hint="Lower numbers show first"
            error={formState.errors.sortOrder?.message}
          >
            <Input
              type="number"
              min={0}
              max={999}
              {...register('sortOrder', { valueAsNumber: true })}
            />
          </Field>
        </div>
        <Field
          id="fee-note"
          label="Note"
          hint="Optional, shown under the name"
          error={formState.errors.note?.message}
        >
          <Input {...register('note')} />
        </Field>
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <Switch
              id="fee-active"
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Show on the website"
            />
          )}
        />
        <div className="flex justify-end">
          <Button type="submit" loading={formState.isSubmitting}>
            {feeId ? 'Save' : 'Add fee'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
