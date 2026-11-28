import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { Controller, lazySchema, useForm, useWatch } from '@/components/forms/form-lite';

/**
 * form-lite stands in for React Hook Form on the public forms. These checks
 * cover the behaviour those forms rely on.
 */

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name.'),
  years: z.coerce.number().int().min(1, 'At least one year.'),
  offers: z.array(z.enum(['talks', 'mentoring'])).min(1, 'Pick one.'),
  provider: z.enum(['paystack', 'flutterwave']),
  consent: z.literal(true, 'Please agree.'),
});
type Values = { name: string; years: string; offers: string[]; provider: string; consent: boolean };

const Harness = ({
  onValid,
  onInvalid,
  exposeReset,
}: {
  onValid: (values: z.output<typeof schema>) => void;
  onInvalid?: (errors: object) => void;
  exposeReset?: (
    reset: (values?: Partial<Values>) => void,
    setError: (name: 'name', e: { message: string }) => void,
  ) => void;
}) => {
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: lazySchema(async () => schema),
    defaultValues: { name: '', years: '', offers: [], provider: 'paystack', consent: false },
    mode: 'onBlur',
    shouldFocusError: false,
  });
  const { register, formState, control } = form;
  const provider = useWatch({ control, name: 'provider' });
  exposeReset?.(form.reset, form.setError);
  return (
    <form noValidate onSubmit={form.handleSubmit(onValid, onInvalid)}>
      <label htmlFor="name">Name</label>
      <input id="name" {...register('name')} />
      <span data-testid="name-error">{formState.errors.name?.message}</span>
      <label htmlFor="years">Years</label>
      <input id="years" {...register('years')} />
      <span data-testid="years-error">{formState.errors.years?.message}</span>
      {(['talks', 'mentoring'] as const).map((value) => (
        <label key={value}>
          <input type="checkbox" value={value} {...register('offers')} /> {value}
        </label>
      ))}
      {(['paystack', 'flutterwave'] as const).map((value) => (
        <label key={value}>
          <input type="radio" value={value} {...register('provider')} /> {value}
        </label>
      ))}
      <span data-testid="provider">{provider}</span>
      <Controller
        control={control}
        name="consent"
        render={({ field }) => (
          <label>
            <input
              type="checkbox"
              checked={Boolean(field.value)}
              onChange={(event) => field.onChange(event.target.checked)}
            />
            I agree
          </label>
        )}
      />
      <span data-testid="submitting">{String(formState.isSubmitting)}</span>
      <button type="submit">Send</button>
    </form>
  );
};

describe('form-lite', () => {
  it('validates on blur and on submit, and re-checks a field as it is corrected', async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    const onInvalid = vi.fn();
    render(<Harness onValid={onValid} onInvalid={onInvalid} />);

    await user.type(screen.getByLabelText('Name'), 'A');
    await user.tab();
    await waitFor(() =>
      expect(screen.getByTestId('name-error')).toHaveTextContent('Enter a name.'),
    );

    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onInvalid).toHaveBeenCalledTimes(1));
    expect(Object.keys(onInvalid.mock.calls[0]?.[0] ?? {})).toEqual(
      expect.arrayContaining(['name', 'years', 'offers', 'consent']),
    );
    expect(onValid).not.toHaveBeenCalled();

    // After a submit, fixing a field clears its message as you type.
    await user.type(screen.getByLabelText('Name'), 'da');
    await waitFor(() => expect(screen.getByTestId('name-error')).toBeEmptyDOMElement());
  });

  it('collects checkbox groups and radios, follows a Controller, and passes parsed values', async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    render(<Harness onValid={onValid} />);

    await user.type(screen.getByLabelText('Name'), 'Ada');
    await user.type(screen.getByLabelText('Years'), '6');
    await user.click(screen.getByLabelText('mentoring'));
    await user.click(screen.getByLabelText('flutterwave'));
    expect(screen.getByTestId('provider')).toHaveTextContent('flutterwave');
    await user.click(screen.getByLabelText('I agree'));
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(onValid).toHaveBeenCalledTimes(1));
    expect(onValid.mock.calls[0]?.[0]).toEqual({
      name: 'Ada',
      years: 6,
      offers: ['mentoring'],
      provider: 'flutterwave',
      consent: true,
    });
    expect(screen.getByTestId('submitting')).toHaveTextContent('false');
  });

  it('shows server errors with setError and puts every input back on reset', async () => {
    const user = userEvent.setup();
    let reset: ((values?: Partial<Values>) => void) | undefined;
    let setError: ((name: 'name', error: { message: string }) => void) | undefined;
    render(
      <Harness
        onValid={vi.fn()}
        exposeReset={(r, s) => {
          reset = r;
          setError = s;
        }}
      />,
    );
    await user.type(screen.getByLabelText('Name'), 'Typed');
    await user.click(screen.getByLabelText('talks'));

    act(() => setError?.('name', { message: 'That name is taken.' }));
    expect(screen.getByTestId('name-error')).toHaveTextContent('That name is taken.');

    act(() => reset?.());
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('talks')).not.toBeChecked();
    expect(screen.getByLabelText('paystack')).toBeChecked();
    expect(screen.getByTestId('name-error')).toBeEmptyDOMElement();
  });
});
