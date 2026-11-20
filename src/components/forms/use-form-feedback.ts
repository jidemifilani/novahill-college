'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldErrors, FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { ApiError, toErrorMessage } from '@/lib/client/api';

/**
 * Shared submit feedback for forms: collects validation errors into a
 * focusable summary, maps server field errors back onto inputs, and keeps a
 * single top-level message for failures that are not about one field
 * (rate limits, closed admissions, network loss).
 *
 * Focus moves in an effect, after React has committed the summary or alert.
 * Moving it straight from the submit handler would target an element that does
 * not exist yet the first time a form fails.
 *
 * `bindSummary` and `bindAlert` are callback refs, not ref objects, so the
 * React Compiler does not treat the returned state as ref reads.
 */

export type SummaryItem = { field: string; message: string };

const flatten = (errors: FieldErrors, prefix = ''): SummaryItem[] =>
  Object.entries(errors).flatMap(([key, value]) => {
    if (!value) return [];
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && 'message' in value && typeof value.message === 'string') {
      return [{ field: path, message: value.message }];
    }
    return typeof value === 'object' ? flatten(value as FieldErrors, path) : [];
  });

type FocusTarget = 'summary' | 'alert' | null;

export const useFormFeedback = <T extends FieldValues>(setError: UseFormSetError<T>) => {
  const [summary, setSummary] = useState<SummaryItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  // A counter rather than a boolean so two identical failures in a row still refocus.
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget; n: number }>({
    target: null,
    n: 0,
  });
  const summaryEl = useRef<HTMLDivElement | null>(null);
  const alertEl = useRef<HTMLDivElement | null>(null);

  const bindSummary = useCallback((element: HTMLDivElement | null) => {
    summaryEl.current = element;
  }, []);
  const bindAlert = useCallback((element: HTMLDivElement | null) => {
    alertEl.current = element;
  }, []);

  useEffect(() => {
    if (focusRequest.target === 'summary') summaryEl.current?.focus();
    if (focusRequest.target === 'alert') alertEl.current?.focus();
  }, [focusRequest]);

  const requestFocus = useCallback((target: FocusTarget) => {
    setFocusRequest((current) => ({ target, n: current.n + 1 }));
  }, []);

  const onInvalid = useCallback(
    (errors: FieldErrors<T>) => {
      setFormError(null);
      setSummary(flatten(errors));
      requestFocus('summary');
    },
    [requestFocus],
  );

  const onServerError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.fieldErrors.length > 0) {
        for (const item of error.fieldErrors) {
          setError(item.path as Path<T>, { type: 'server', message: item.message });
        }
        setSummary(error.fieldErrors.map((item) => ({ field: item.path, message: item.message })));
        setFormError(null);
        requestFocus('summary');
        return;
      }
      setSummary([]);
      setFormError(toErrorMessage(error));
      requestFocus('alert');
    },
    [setError, requestFocus],
  );

  const reset = useCallback(() => {
    setSummary([]);
    setFormError(null);
  }, []);

  return { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset };
};
