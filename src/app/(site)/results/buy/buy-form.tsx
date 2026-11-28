'use client';

import { CreditCard } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import type { PayOption } from '@/components/billing/pay-button';
import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { api } from '@/lib/client/api';
import type { ResultPinPurchaseInput } from '@/lib/validation/result-pins';

const id = (field: string) => `buy-${field}`;

const testSuffix = (option: PayOption) =>
  option.mode === 'test' && option.name !== 'simulator' ? ' (test mode)' : '';

/** Who the PIN is for and who pays; the server sets the price. */
export const BuyForm = ({
  terms,
  providers,
  price,
}: {
  terms: { id: string; label: string }[];
  providers: PayOption[];
  price: string;
}) => {
  const form = useForm<ResultPinPurchaseInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/result-pins').then((module) => module.resultPinPurchaseSchema),
    ),
    defaultValues: {
      admissionNumber: '',
      lastName: '',
      termId: terms[0]?.id ?? '',
      payerName: '',
      payerEmail: '',
      provider: providers[0]?.name,
    },
    mode: 'onBlur',
  });
  const { register, handleSubmit, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);
  const provider = useWatch({ control: form.control, name: 'provider' });
  const chosen = providers.find((option) => option.name === provider) ?? providers[0];

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      const result = await api.post<{ authorizationUrl: string }>(
        '/api/public/results/buy',
        values,
      );
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <div className="flex flex-col gap-4">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Payment could not start">
          {formError}
        </InlineAlert>
      ) : null}
      <Card>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
          <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
          <fieldset className="flex flex-col gap-5">
            <legend className="text-fg mb-4 text-lg font-semibold">The student</legend>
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
              <Field
                id={id('lastName')}
                label="Student's surname"
                required
                hint="As it appears on the report card"
                error={formState.errors.lastName?.message}
              >
                <Input autoComplete="off" {...register('lastName')} />
              </Field>
            </div>
            <Field id={id('termId')} label="Term" required error={formState.errors.termId?.message}>
              <Select {...register('termId')}>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.label}
                  </option>
                ))}
              </Select>
            </Field>
          </fieldset>
          <fieldset className="flex flex-col gap-5">
            <legend className="text-fg mb-4 text-lg font-semibold">You</legend>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id={id('payerName')}
                label="Your name"
                required
                error={formState.errors.payerName?.message}
              >
                <Input autoComplete="name" {...register('payerName')} />
              </Field>
              <Field
                id={id('payerEmail')}
                label="Your email"
                required
                hint="The PIN and receipt are sent here"
                error={formState.errors.payerEmail?.message}
              >
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  {...register('payerEmail')}
                />
              </Field>
            </div>
          </fieldset>
          {providers.length > 1 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg mb-2 text-sm font-medium">Pay with</legend>
              <div className="flex flex-wrap gap-3">
                {providers.map((option) => (
                  <label
                    key={option.name}
                    className="border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent-soft text-fg flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium"
                  >
                    <input
                      type="radio"
                      value={option.name}
                      className="accent-accent size-4"
                      {...register('provider')}
                    />
                    {option.label}
                    {testSuffix(option)}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <div>
            <Button type="submit" loading={formState.isSubmitting}>
              <CreditCard aria-hidden size={16} strokeWidth={1.75} /> Pay {price}
              {chosen ? ` with ${chosen.label}${testSuffix(chosen)}` : ''}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
