'use client';

import { KeyRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { ResultCheckInput } from '@/lib/validation/result-pins';

const id = (field: string) => `check-${field}`;

/** Admission number, term and PIN: one use of the PIN opens the report card. */
export const CheckForm = ({
  terms,
  initial,
}: {
  terms: { id: string; label: string }[];
  initial: { admissionNumber: string; termId: string };
}) => {
  const router = useRouter();
  const form = useForm<ResultCheckInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/result-pins').then((module) => module.resultCheckSchema),
    ),
    defaultValues: { ...initial, pin: '' },
    mode: 'onBlur',
  });
  const { register, handleSubmit, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      const result = await api.post<{ usesLeft: number; next: string }>(
        '/api/public/results/check',
        values,
      );
      toast.success('PIN accepted', {
        description:
          result.usesLeft === 0
            ? 'That was the last use of this PIN. Print or save the result now.'
            : `This PIN can be used ${result.usesLeft} more ${result.usesLeft === 1 ? 'time' : 'times'}.`,
      });
      router.push(result.next);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <div className="flex flex-col gap-4">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="The result could not be opened">
          {formError}
        </InlineAlert>
      ) : null}
      <Card>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={id('admissionNumber')}
              label="Admission number"
              required
              hint="For example NHC/2024/0042"
              error={formState.errors.admissionNumber?.message}
            >
              <Input
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                {...register('admissionNumber')}
              />
            </Field>
            <Field id={id('termId')} label="Term" required error={formState.errors.termId?.message}>
              <Select {...register('termId')}>
                <option value="">Choose a term</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            id={id('pin')}
            label="Result PIN"
            required
            hint="12 digits, from the receipt, the email or the bursary slip"
            error={formState.errors.pin?.message}
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              spellCheck={false}
              placeholder="1234-5678-9012"
              className="font-mono tracking-wider"
              {...register('pin')}
            />
          </Field>
          <div>
            <Button type="submit" loading={formState.isSubmitting}>
              <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Check result
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
