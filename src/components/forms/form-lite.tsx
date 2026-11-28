'use client';

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FocusEvent,
  type ReactElement,
} from 'react';
import type { ZodType } from 'zod';

/**
 * A small form hook for the public forms, shaped like the parts of React
 * Hook Form they use (register, handleSubmit, formState, setError, reset,
 * setValue/getValues, Controller, useWatch). React Hook Form is about 14 KB
 * gzipped on every page with a form; this is about 2 KB, which keeps those
 * pages inside the 170 KB budget (CLAUDE.md section 8). Staff forms, which
 * use field arrays and more, keep React Hook Form.
 *
 * Inputs stay uncontrolled, as with React Hook Form: values are read from
 * the inputs as they change, so typing does not re-render the form. The
 * shared Zod schema loads on the first validation (lazySchema), so neither
 * Zod nor the schema is in the first download.
 */

export type FieldValues = Record<string, unknown>;
export type FieldError = { type: string; message?: string };
export type FieldErrors<T extends FieldValues = FieldValues> = { [K in keyof T]?: FieldError } & {
  root?: FieldError;
};
export type Path<T> = Extract<keyof T, string>;

export type LiteResolver<TOut = FieldValues> = (
  values: FieldValues,
) => Promise<{ values: TOut; errors: Record<string, FieldError> }>;

/** The shared Zod schema, loaded on first use; `warm()` starts the download early. */
export const lazySchema = <TOut = never,>(
  load: () => Promise<ZodType>,
): LiteResolver<TOut> & { warm: () => void } => {
  let pending: Promise<ZodType> | null = null;
  const schema = () => (pending ??= load());
  const resolver = (async (values: FieldValues) => {
    const result = await (await schema()).safeParseAsync(values);
    if (result.success) return { values: result.data as TOut, errors: {} };
    const errors: Record<string, FieldError> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.map(String).join('.') || 'root';
      errors[path] ??= { type: issue.code, message: issue.message };
    }
    return { values: values as TOut, errors };
  }) as LiteResolver<TOut> & { warm: () => void };
  resolver.warm = () => void schema();
  return resolver;
};

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type RegisterOptions = {
  valueAsNumber?: boolean;
  setValueAs?: (value: unknown) => unknown;
};

const clone = <T,>(value: T): T => (value === undefined ? value : structuredClone(value));

/** The store behind one form. Plain JavaScript; React subscribes to it. */
const createStore = <TIn extends FieldValues, TOut>(options: {
  defaultValues: TIn;
  resolver: LiteResolver<TOut>;
  mode?: 'onSubmit' | 'onBlur' | 'onChange';
  shouldFocusError?: boolean;
}) => {
  let defaults = clone(options.defaultValues);
  let values: FieldValues = clone(options.defaultValues);
  let snapshot = {
    errors: {} as FieldErrors<TIn>,
    isSubmitting: false,
    isSubmitted: false,
    isSubmitSuccessful: false,
  };
  const formListeners = new Set<() => void>();
  const fieldListeners = new Map<string, Set<() => void>>();
  const elements = new Map<string, Set<Field>>();
  const registered = new Map<string, { opts: RegisterOptions; props: object }>();

  const emitForm = () => formListeners.forEach((listener) => listener());
  const emitField = (name: string) => fieldListeners.get(name)?.forEach((listener) => listener());
  const update = (patch: Partial<typeof snapshot>) => {
    snapshot = { ...snapshot, ...patch };
    emitForm();
  };
  const setFieldError = (name: string, error: FieldError | undefined) => {
    const current = snapshot.errors as Record<string, FieldError | undefined>;
    if (current[name] === error) return;
    const next = { ...current };
    if (error) next[name] = error;
    else delete next[name];
    update({ errors: next as FieldErrors<TIn> });
  };

  /** Puts a value into the inputs registered under a name. */
  const paint = (name: string) => {
    const value = values[name];
    for (const element of elements.get(name) ?? []) {
      if (
        element instanceof HTMLInputElement &&
        (element.type === 'checkbox' || element.type === 'radio')
      ) {
        element.checked = Array.isArray(value)
          ? value.includes(element.value)
          : element.type === 'radio'
            ? value === element.value
            : Boolean(value);
      } else if (!(element instanceof HTMLInputElement && element.type === 'file')) {
        element.value = value === undefined || value === null ? '' : String(value);
      }
    }
  };

  /** Reads a value back from the inputs registered under a name. */
  const read = (name: string): unknown => {
    const group = [...(elements.get(name) ?? [])];
    const first = group[0];
    if (!first) return values[name];
    const opts = registered.get(name)?.opts ?? {};
    let raw: unknown;
    if (first instanceof HTMLInputElement && first.type === 'checkbox') {
      raw =
        Array.isArray(values[name]) || group.length > 1
          ? group
              .filter((element) => (element as HTMLInputElement).checked)
              .map((element) => element.value)
          : first.checked;
    } else if (first instanceof HTMLInputElement && first.type === 'radio') {
      raw = group.find((element) => (element as HTMLInputElement).checked)?.value ?? '';
    } else {
      raw = first.value;
      if (opts.valueAsNumber) raw = raw === '' ? Number.NaN : Number(raw);
    }
    return opts.setValueAs ? opts.setValueAs(raw) : raw;
  };

  const validate = async (only?: string) => {
    const result = await options.resolver(values);
    if (only) {
      setFieldError(only, result.errors[only]);
      return result;
    }
    update({ errors: result.errors as FieldErrors<TIn> });
    return result;
  };

  const shouldValidateOnChange = (name: string) =>
    options.mode === 'onChange' ||
    snapshot.isSubmitted ||
    Boolean((snapshot.errors as Record<string, unknown>)[name]);

  const store = {
    subscribeForm: (listener: () => void) => {
      formListeners.add(listener);
      return () => void formListeners.delete(listener);
    },
    subscribeField: (name: string, listener: () => void) => {
      const set = fieldListeners.get(name) ?? new Set();
      set.add(listener);
      fieldListeners.set(name, set);
      return () => void set.delete(listener);
    },
    snapshot: () => snapshot,
    get: (name: string) => values[name],

    /** Same props object for a name on every render, so the ref never re-runs. */
    register: (name: string, opts: RegisterOptions = {}) => {
      const known = registered.get(name);
      if (known) {
        known.opts = opts;
        return known.props;
      }
      const props = {
        name,
        ref: (element: Field | null) => {
          if (!element) return;
          const group = elements.get(name) ?? new Set<Field>();
          group.add(element);
          elements.set(name, group);
          paint(name);
          return () => void group.delete(element);
        },
        onChange: (event: ChangeEvent<Field>) => {
          void event;
          values = { ...values, [name]: read(name) };
          emitField(name);
          if (shouldValidateOnChange(name)) void validate(name);
        },
        onBlur: (event: FocusEvent<Field>) => {
          void event;
          if (options.mode === 'onBlur' || options.mode === 'onChange' || snapshot.isSubmitted) {
            void validate(name);
          }
        },
      };
      registered.set(name, { opts, props });
      return props;
    },

    /** For Controller: a value set by a component rather than an input. */
    change: (name: string, value: unknown) => {
      values = { ...values, [name]: value };
      paint(name);
      emitField(name);
      if (shouldValidateOnChange(name)) void validate(name);
    },
    blur: (name: string) => {
      if (options.mode === 'onBlur' || snapshot.isSubmitted) void validate(name);
    },

    handleSubmit:
      (onValid: (values: TOut) => unknown, onInvalid?: (errors: FieldErrors<TIn>) => unknown) =>
      async (event?: { preventDefault?: () => void }) => {
        event?.preventDefault?.();
        // Autofill does not always fire change events: read every input once more.
        for (const name of elements.keys()) values = { ...values, [name]: read(name) };
        update({ isSubmitting: true, isSubmitted: true, isSubmitSuccessful: false });
        try {
          const result = await validate();
          if (Object.keys(result.errors).length > 0) {
            if (options.shouldFocusError !== false) {
              const first = Object.keys(result.errors)[0];
              const element = first ? [...(elements.get(first) ?? [])][0] : undefined;
              element?.focus();
            }
            await onInvalid?.(result.errors as FieldErrors<TIn>);
            return;
          }
          await onValid(result.values);
          update({ isSubmitSuccessful: true });
        } finally {
          update({ isSubmitting: false });
        }
      },

    setError: (name: string, error: { type?: string; message?: string }) =>
      setFieldError(name, {
        type: error.type ?? 'manual',
        ...(error.message ? { message: error.message } : {}),
      }),

    setValue: (name: string, value: unknown, opts?: { shouldValidate?: boolean }) => {
      values = { ...values, [name]: value };
      paint(name);
      emitField(name);
      if (opts?.shouldValidate) void validate(name);
    },

    getValues: (name?: string) => (name === undefined ? clone(values) : values[name]),

    reset: (next?: Partial<TIn>) => {
      if (next) defaults = { ...defaults, ...clone(next) };
      values = clone(defaults);
      for (const name of new Set([...elements.keys(), ...Object.keys(values)])) {
        paint(name);
        emitField(name);
      }
      update({ errors: {} as FieldErrors<TIn>, isSubmitted: false, isSubmitSuccessful: false });
    },
  };
  return store;
};

export type Control<TIn extends FieldValues = FieldValues> = ReturnType<
  typeof createStore<TIn, unknown>
>;

type RegisteredProps = {
  name: string;
  ref: (element: Field | null) => void | (() => void);
  onChange: (event: ChangeEvent<Field>) => void;
  onBlur: (event: FocusEvent<Field>) => void;
};

export const useForm = <TIn extends FieldValues, _TContext = unknown, TOut = TIn>(options: {
  defaultValues: TIn;
  resolver: LiteResolver<TOut>;
  mode?: 'onSubmit' | 'onBlur' | 'onChange';
  reValidateMode?: 'onChange' | 'onBlur';
  shouldFocusError?: boolean;
}) => {
  const [store] = useState(() => createStore<TIn, TOut>(options));
  const formState = useSyncExternalStore(store.subscribeForm, store.snapshot, store.snapshot);
  const register = useCallback(
    (name: Path<TIn>, opts?: RegisterOptions) => store.register(name, opts) as RegisteredProps,
    [store],
  );
  return {
    register,
    formState,
    control: store as unknown as Control<TIn>,
    handleSubmit: store.handleSubmit,
    setError: store.setError as (
      name: Path<TIn> | 'root' | `root.${string}`,
      error: { type?: string; message?: string },
    ) => void,
    setValue: store.setValue as <N extends Path<TIn>>(
      name: N,
      value: TIn[N],
      opts?: { shouldValidate?: boolean },
    ) => void,
    getValues: store.getValues as {
      (): TIn;
      <N extends Path<TIn>>(name: N): TIn[N];
    },
    reset: store.reset as (values?: Partial<TIn>) => void,
  };
};

/** The current value of one field; re-renders only when that field changes. */
export const useWatch = <TIn extends FieldValues, N extends Path<TIn>>({
  control,
  name,
}: {
  control: Control<TIn>;
  name: N;
}): TIn[N] =>
  useSyncExternalStore(
    (listener) => control.subscribeField(name, listener),
    () => control.get(name) as TIn[N],
    () => control.get(name) as TIn[N],
  );

/** A field whose value a component manages (checkboxes, switches). */
export const Controller = <TIn extends FieldValues, N extends Path<TIn>>({
  control,
  name,
  render,
}: {
  control: Control<TIn>;
  name: N;
  render: (props: {
    field: {
      name: N;
      value: TIn[N];
      onChange: (value: unknown) => void;
      onBlur: () => void;
      ref: () => void;
    };
  }) => ReactElement;
}) => {
  const value = useWatch({ control, name });
  return render({
    field: {
      name,
      value,
      onChange: (next) => {
        const target = (next as { target?: { type?: string; checked?: boolean; value?: unknown } })
          ?.target;
        control.change(
          name,
          target ? (target.type === 'checkbox' ? target.checked : target.value) : next,
        );
      },
      onBlur: () => control.blur(name),
      ref: () => undefined,
    },
  });
};
