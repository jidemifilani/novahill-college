'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Controller, useFieldArray, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { BusRouteInput, BusRouteOutput } from '@/lib/validation/operations';

const id = (field: string) => `route-${field.replaceAll('.', '-')}`;

const blankStop = { id: '', name: '', landmark: '', pickupTime: '', dropoffTime: '' };

export const RouteForm = ({ routeId, defaults }: { routeId?: string; defaults: BusRouteInput }) => {
  const router = useRouter();
  const form = useForm<BusRouteInput, unknown, BusRouteOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/operations').then((module) => module.busRouteSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const stops = useFieldArray({ control, name: 'stops' });
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      if (routeId) {
        await api.patch(`/api/admin/transport/${routeId}`, values);
        toast.success('Route saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/transport', values);
        toast.success('Route added');
        router.replace(`/admin/transport/${created.id}`);
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  const stopError = (index: number, field: keyof typeof blankStop) =>
    formState.errors.stops?.[index]?.[field]?.message;

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <Card className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-[8rem_1fr]">
          <Field id={id('code')} label="Code" required error={formState.errors.code?.message}>
            <Input autoCapitalize="characters" {...register('code')} />
          </Field>
          <Field
            id={id('name')}
            label="Route name"
            required
            hint="e.g. Lekki Phase 1 to Ajah"
            error={formState.errors.name?.message}
          >
            <Input {...register('name')} />
          </Field>
        </div>
        <Field
          id={id('description')}
          label="Description"
          hint="Optional, shown on the website"
          error={formState.errors.description?.message}
        >
          <Textarea rows={2} {...register('description')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-4">
          <Field
            id={id('morningDeparts')}
            label="Morning start"
            required
            hint="First stop, 24-hour"
            error={formState.errors.morningDeparts?.message}
          >
            <Input inputMode="numeric" placeholder="06:30" {...register('morningDeparts')} />
          </Field>
          <Field
            id={id('afternoonDeparts')}
            label="Leaves school"
            required
            hint="24-hour"
            error={formState.errors.afternoonDeparts?.message}
          >
            <Input inputMode="numeric" placeholder="14:15" {...register('afternoonDeparts')} />
          </Field>
          <Field
            id={id('feePerTermNaira')}
            label="Fee per term (₦)"
            required
            error={formState.errors.feePerTermNaira?.message}
          >
            <Input inputMode="numeric" {...register('feePerTermNaira', { valueAsNumber: true })} />
          </Field>
          <Field id={id('seats')} label="Seats" required error={formState.errors.seats?.message}>
            <Input inputMode="numeric" {...register('seats', { valueAsNumber: true })} />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('driverName')}
            label="Driver"
            hint="Staff only, never on the website"
            error={formState.errors.driverName?.message}
          >
            <Input {...register('driverName')} />
          </Field>
          <Field
            id={id('driverPhone')}
            label="Driver's phone"
            hint="Staff only"
            error={formState.errors.driverPhone?.message}
          >
            <Input type="tel" {...register('driverPhone')} />
          </Field>
        </div>
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <Switch
              id={id('isActive')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Running"
              description="Running routes appear on the School bus page and in the parent portal."
            />
          )}
        />
      </Card>

      <Card as="section" aria-labelledby="stops-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="stops-heading" className="text-fg text-lg font-semibold">
            Stops, in order
          </h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => stops.append(blankStop)}
          >
            <Plus aria-hidden size={16} strokeWidth={1.75} /> Add stop
          </Button>
        </div>
        {formState.errors.stops?.root?.message || formState.errors.stops?.message ? (
          <p className="text-danger text-sm font-medium">
            {formState.errors.stops?.root?.message ?? formState.errors.stops?.message}
          </p>
        ) : null}
        <ol className="flex flex-col gap-4">
          {stops.fields.map((stop, index) => (
            <li
              key={stop.id}
              className="border-line flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0"
            >
              <input type="hidden" {...register(`stops.${index}.id`)} />
              <div className="grid gap-3 sm:grid-cols-[1.4fr_1.4fr_7rem_7rem]">
                <Field
                  id={id(`stops.${index}.name`)}
                  label={`Stop ${index + 1}`}
                  required
                  error={stopError(index, 'name')}
                >
                  <Input {...register(`stops.${index}.name`)} />
                </Field>
                <Field
                  id={id(`stops.${index}.landmark`)}
                  label="Landmark"
                  hint="Optional"
                  error={stopError(index, 'landmark')}
                >
                  <Input {...register(`stops.${index}.landmark`)} />
                </Field>
                <Field
                  id={id(`stops.${index}.pickupTime`)}
                  label="Pick-up"
                  required
                  error={stopError(index, 'pickupTime')}
                >
                  <Input
                    inputMode="numeric"
                    placeholder="06:45"
                    {...register(`stops.${index}.pickupTime`)}
                  />
                </Field>
                <Field
                  id={id(`stops.${index}.dropoffTime`)}
                  label="Drop-off"
                  required
                  error={stopError(index, 'dropoffTime')}
                >
                  <Input
                    inputMode="numeric"
                    placeholder="15:05"
                    {...register(`stops.${index}.dropoffTime`)}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === 0}
                  onClick={() => stops.move(index, index - 1)}
                  aria-label={`Move stop ${index + 1} up`}
                >
                  <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === stops.fields.length - 1}
                  onClick={() => stops.move(index, index + 1)}
                  aria-label={`Move stop ${index + 1} down`}
                >
                  <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => stops.remove(index)}
                  aria-label={`Remove stop ${index + 1}`}
                >
                  <Trash2 aria-hidden size={16} strokeWidth={1.75} /> Remove
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-muted text-xs">
          Removing a stop takes its riders off the bus; you can then put them on another stop.
        </p>
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {routeId ? 'Save route' : 'Add route'}
        </Button>
      </div>
    </form>
  );
};
