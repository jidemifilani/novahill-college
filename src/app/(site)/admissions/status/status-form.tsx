'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { ArrowRight, CalendarClock, CircleDot, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button, buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { api } from '@/lib/client/api';
import { formatDate, formatDateTime } from '@/lib/utils';
import type { ApplicationStatusQuery } from '@/lib/validation/public';

type StatusResult = {
  reference: string;
  applicantFirstName: string;
  entryLevel: string;
  status: string;
  statusLabel: string;
  guidance: string;
  submittedAt: string;
  examDate: string | null;
  timeline: { status: string; at: string }[];
  manageUrl?: string;
};

const id = (field: string) => `status-${field}`;

const TONE: Record<string, 'accent' | 'gold' | 'success' | 'danger' | 'neutral'> = {
  SUBMITTED: 'neutral',
  UNDER_REVIEW: 'accent',
  EXAM_SCHEDULED: 'gold',
  OFFERED: 'success',
  ADMITTED: 'success',
  DECLINED: 'danger',
  WITHDRAWN: 'neutral',
};

export const StatusForm = ({ initialReference }: { initialReference: string }) => {
  const [result, setResult] = useState<StatusResult | null>(null);
  const form = useForm<ApplicationStatusQuery>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/public').then((module) => module.applicationStatusQuerySchema),
    ),
    defaultValues: { reference: initialReference, guardianEmail: '' },
    mode: 'onBlur',
  });
  const { register, handleSubmit, formState } = form;
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    resetFeedback();
    setResult(null);
    try {
      setResult(await api.post<StatusResult>('/api/public/applications/status', values));
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={id('reference')}
              label="Application reference"
              required
              hint="For example NHC-27-00042"
              error={formState.errors.reference?.message}
            >
              <Input autoCapitalize="characters" autoComplete="off" {...register('reference')} />
            </Field>
            <Field
              id={id('guardianEmail')}
              label="Parent or guardian email"
              required
              error={formState.errors.guardianEmail?.message}
            >
              <Input
                type="email"
                inputMode="email"
                autoComplete="email"
                {...register('guardianEmail')}
              />
            </Field>
          </div>
          <div>
            <Button type="submit" loading={formState.isSubmitting}>
              <Search aria-hidden size={16} strokeWidth={1.75} /> Check status
            </Button>
          </div>
        </form>
      </Card>

      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="No match found">
          {formError}
        </InlineAlert>
      ) : null}

      {result ? (
        <Card
          holo
          as="section"
          aria-labelledby="status-result"
          className="rise-in flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-subtle text-sm">
                {result.reference} · {result.applicantFirstName} · {result.entryLevel}
              </p>
              <h2 id="status-result" className="text-title text-fg mt-1">
                {result.statusLabel}
              </h2>
            </div>
            <Badge tone={TONE[result.status] ?? 'accent'}>{result.statusLabel}</Badge>
          </div>
          <p className="text-muted">{result.guidance}</p>
          {result.manageUrl ? (
            <div>
              <Link href={result.manageUrl} className={buttonClasses('primary', 'md')}>
                Open your application page <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
              </Link>
              <p className="text-subtle mt-2 text-sm">
                Pay fees, book the entrance assessment, upload documents and read any offer.
              </p>
            </div>
          ) : null}
          {result.examDate ? (
            <InlineAlert tone="info" title="Entrance assessment" live={false}>
              <span className="inline-flex items-center gap-2">
                <CalendarClock aria-hidden size={16} strokeWidth={1.75} />{' '}
                {formatDateTime(result.examDate)}
              </span>
            </InlineAlert>
          ) : null}
          <div>
            <h3 className="text-fg mb-3 text-sm font-semibold">History</h3>
            <ol className="flex flex-col gap-2">
              {result.timeline.map((step, index) => (
                <li
                  key={`${step.status}-${index}`}
                  className="text-muted flex items-center gap-3 text-sm"
                >
                  <CircleDot
                    aria-hidden
                    size={16}
                    strokeWidth={1.75}
                    className={
                      index === result.timeline.length - 1 ? 'text-accent-text' : 'text-subtle'
                    }
                  />
                  <span className="text-fg">{step.status}</span>
                  <span>{formatDate(step.at)}</span>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      ) : null}
    </div>
  );
};
