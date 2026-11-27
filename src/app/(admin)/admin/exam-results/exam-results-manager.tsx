'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { ApiAction } from '@/components/admin/api-action';
import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Switch } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import {
  EXAMS,
  type ExamName,
  type ExamResultInput,
  type ExamResultOutput,
} from '@/lib/validation/website';

type Row = {
  id: string;
  year: number;
  exam: ExamName;
  candidates: number;
  fiveCreditsWithCore: number;
  distinctions: number | null;
  note: string | null;
  isPublished: boolean;
};

const id = (field: string) => `exam-${field}`;
const optionalNumber = (value: unknown) =>
  value === '' || value === null || value === undefined ? null : Number(value);
const percent = (part: number, whole: number) => `${Math.round((part / whole) * 1000) / 10}%`;

export const ExamResultsManager = ({ rows, defaultYear }: { rows: Row[]; defaultYear: number }) => {
  const router = useRouter();
  const blank: ExamResultInput = {
    year: defaultYear,
    exam: 'WAEC',
    candidates: Number.NaN,
    fiveCreditsWithCore: Number.NaN,
    distinctions: null,
    note: '',
    isPublished: true,
  };
  const form = useForm<ExamResultInput, unknown, ExamResultOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/website').then((module) => module.examResultSchema),
    ),
    defaultValues: blank,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      await api.put('/api/admin/exam-results', values);
      toast.success(`${values.exam} ${values.year} saved`);
      form.reset(blank);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  const edit = (row: Row) => {
    reset();
    form.reset({
      year: row.year,
      exam: row.exam,
      candidates: row.candidates,
      fiveCreditsWithCore: row.fiveCreditsWithCore,
      distinctions: row.distinctions,
      note: row.note ?? '',
      isPublished: row.isPublished,
    });
    document.getElementById(id('candidates'))?.focus();
  };

  return (
    <div className="flex flex-col gap-8">
      <form noValidate onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
        <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
            {formError}
          </InlineAlert>
        ) : null}
        <Card className="flex flex-col gap-5">
          <h2 className="text-fg text-lg font-semibold">Add or update a year</h2>
          <p className="text-muted -mt-3 text-sm">
            Saving the same exam and year again replaces the figures.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id={id('year')} label="Year" required error={formState.errors.year?.message}>
              <Input
                type="number"
                inputMode="numeric"
                min={1990}
                max={2100}
                {...register('year', { valueAsNumber: true })}
              />
            </Field>
            <Field id={id('exam')} label="Exam" required error={formState.errors.exam?.message}>
              <Select {...register('exam')}>
                {EXAMS.map((exam) => (
                  <option key={exam} value={exam}>
                    {exam}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field
              id={id('candidates')}
              label="Candidates"
              required
              error={formState.errors.candidates?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                {...register('candidates', { valueAsNumber: true })}
              />
            </Field>
            <Field
              id={id('fiveCreditsWithCore')}
              label="5+ credits incl. English & Maths"
              required
              error={formState.errors.fiveCreditsWithCore?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                {...register('fiveCreditsWithCore', { valueAsNumber: true })}
              />
            </Field>
            <Field
              id={id('distinctions')}
              label="Distinctions"
              hint="Optional"
              error={formState.errors.distinctions?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                {...register('distinctions', { setValueAs: optionalNumber })}
              />
            </Field>
          </div>
          <Field
            id={id('note')}
            label="Note"
            hint="Optional, e.g. “Best result in the school's history”."
            error={formState.errors.note?.message}
          >
            <Input {...register('note')} />
          </Field>
          <Controller
            control={control}
            name="isPublished"
            render={({ field }) => (
              <Switch
                id={id('isPublished')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Show on the website"
              />
            )}
          />
        </Card>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={formState.isSubmitting}>
            Save results
          </Button>
          {formState.isDirty ? (
            <Button type="button" variant="ghost" onClick={() => form.reset(blank)}>
              Clear
            </Button>
          ) : null}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted">No results entered yet. Start with last year&apos;s WAEC.</p>
      ) : (
        <Table caption="Published and draft exam results">
          <thead>
            <tr>
              <Th>Exam</Th>
              <Th>Candidates</Th>
              <Th>5+ credits incl. English & Maths</Th>
              <Th>Visibility</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td className="font-semibold">
                  {row.exam} {row.year}
                </Td>
                <Td className="text-muted tabular-nums">{row.candidates}</Td>
                <Td className="tabular-nums">
                  {row.fiveCreditsWithCore}{' '}
                  <span className="text-muted">({percent(row.fiveCreditsWithCore, row.candidates)})</span>
                </Td>
                <Td>
                  {row.isPublished ? (
                    <Badge tone="success">Public</Badge>
                  ) : (
                    <Badge tone="neutral">Hidden</Badge>
                  )}
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => edit(row)}
                      aria-label={`Edit ${row.exam} ${row.year}`}
                    >
                      Edit
                    </Button>
                    <ApiAction
                      endpoint={`/api/admin/exam-results/${row.id}`}
                      method="DELETE"
                      success={`${row.exam} ${row.year} removed`}
                      variant="ghost"
                      confirm={{
                        title: `Remove ${row.exam} ${row.year}?`,
                        description: 'The figures disappear from the results page.',
                        confirmLabel: 'Remove',
                        tone: 'danger',
                      }}
                    >
                      Remove
                    </ApiAction>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
};
