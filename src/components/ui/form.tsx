'use client';

import { Check, ChevronDown } from 'lucide-react';
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

import { cn } from '@/lib/utils';

/**
 * Form primitives. Every field has a visible label, optional hint and an
 * inline error tied to the control with aria-describedby and aria-invalid,
 * so errors sit next to the field they belong to (UI/UX Pro Max: "Error
 * placement" and "Inline validation").
 */

type FieldContextValue = {
  id: string;
  hintId: string;
  errorId: string;
  invalid: boolean;
  describedBy: string | undefined;
};
const FieldContext = createContext<FieldContextValue | null>(null);

const useField = () => useContext(FieldContext);

export const Field = ({
  label,
  hint,
  error,
  required,
  children,
  className,
  id: providedId,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
  required?: boolean;
  children: ReactNode;
  className?: string;
  id?: string;
}) => {
  const generated = useId();
  const id = providedId ?? `field-${generated}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <FieldContext.Provider value={{ id, hintId, errorId, invalid: Boolean(error), describedBy }}>
      <div className={cn('flex flex-col gap-1.5', className)}>
        <label htmlFor={id} className="text-fg text-sm font-medium">
          {label}
          {required ? <span className="text-muted font-normal"> (required)</span> : null}
        </label>
        {children}
        {hint ? (
          <p id={hintId} className="text-subtle text-sm">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-danger rise-in text-sm font-medium">
            {error}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
};

const controlClasses =
  'w-full min-h-11 rounded-md border border-line-strong bg-canvas-raised px-3.5 py-2.5 text-[1rem] text-fg placeholder:text-subtle ' +
  'transition-[border-color,box-shadow] duration-150 ease-out-expo outline-none ' +
  'focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 ' +
  'aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/40 disabled:opacity-60';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    const field = useField();
    return (
      <input
        ref={ref}
        id={props.id ?? field?.id}
        aria-invalid={field?.invalid || undefined}
        aria-describedby={field?.describedBy}
        className={cn(controlClasses, className)}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 5, ...props }, ref) {
  const field = useField();
  return (
    <textarea
      ref={ref}
      rows={rows}
      id={props.id ?? field?.id}
      aria-invalid={field?.invalid || undefined}
      aria-describedby={field?.describedBy}
      className={cn(controlClasses, 'resize-y leading-relaxed', className)}
      {...props}
    />
  );
});

/** Native select: best keyboard, screen-reader and mobile behaviour. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    const field = useField();
    return (
      <div className="relative">
        <select
          ref={ref}
          id={props.id ?? field?.id}
          aria-invalid={field?.invalid || undefined}
          aria-describedby={field?.describedBy}
          className={cn(controlClasses, 'cursor-pointer appearance-none pr-10', className)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          size={16}
          strokeWidth={1.75}
          className="text-muted pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
        />
      </div>
    );
  },
);

export const Checkbox = ({
  checked,
  onCheckedChange,
  label,
  id,
  error,
  describedBy,
}: {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  label: ReactNode;
  id: string;
  error?: string | undefined;
  describedBy?: string;
}) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-start gap-3">
      {/* A native checkbox: keyboard, forms and screen readers work with no library. */}
      <span className="relative mt-0.5 grid size-6 shrink-0 place-items-center">
        <input
          type="checkbox"
          id={id}
          checked={checked}
          onChange={(event) => onCheckedChange(event.target.checked)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={
            [error ? `${id}-error` : null, describedBy].filter(Boolean).join(' ') || undefined
          }
          className="peer press border-line-strong bg-canvas-raised checked:bg-accent checked:border-accent focus-visible:ring-accent aria-invalid:border-danger focus-visible:ring-offset-canvas size-6 cursor-pointer appearance-none rounded-sm border outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        />
        <Check
          aria-hidden
          size={16}
          strokeWidth={1.75}
          className="text-on-accent pointer-events-none absolute hidden peer-checked:block"
        />
      </span>
      <label htmlFor={id} className="text-fg cursor-pointer text-sm leading-relaxed">
        {label}
      </label>
    </div>
    {error ? (
      <p id={`${id}-error`} className="text-danger pl-9 text-sm font-medium">
        {error}
      </p>
    ) : null}
  </div>
);

export const Switch = ({
  checked,
  onCheckedChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  id: string;
}) => (
  <div className="flex items-start justify-between gap-4">
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="text-fg cursor-pointer text-sm font-medium">
        {label}
      </label>
      {description ? (
        <p id={`${id}-description`} className="text-subtle text-sm">
          {description}
        </p>
      ) : null}
    </div>
    {/* The WAI-ARIA switch pattern on a native button: Space and Enter toggle it. */}
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-describedby={description ? `${id}-description` : undefined}
      onClick={() => onCheckedChange(!checked)}
      className="group border-line-strong bg-surface-strong aria-checked:bg-accent focus-visible:ring-accent focus-visible:ring-offset-canvas relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="bg-fg group-aria-checked:bg-on-accent ease-spring block size-5 translate-x-1 rounded-full shadow transition-transform duration-200 group-aria-checked:translate-x-6" />
    </button>
  </div>
);

/**
 * Error summary for a failed submit: focused on appearance, each item links
 * to its field (UI/UX Pro Max "Focusable Error Summary").
 */
export const ErrorSummary = forwardRef<
  HTMLDivElement,
  { errors: { field: string; message: string }[]; title?: string; idFor: (field: string) => string }
>(function ErrorSummary({ errors, title = 'Please check the highlighted fields', idFor }, ref) {
  if (errors.length === 0) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="border-danger/45 bg-danger-soft rise-in rounded-md border px-4 py-3 outline-none"
    >
      <h2 id="error-summary-title" className="text-fg text-sm font-semibold">
        {title}
      </h2>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
        {errors.map((error) => (
          <li key={error.field}>
            <a className="text-danger underline underline-offset-2" href={`#${idFor(error.field)}`}>
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});
