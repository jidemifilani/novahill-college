'use client';

import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** A slider with its label and current value. Arrow keys work, as on any range input. */
export const RangeField = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  valueText,
  onChange,
  trackStyle,
  disabled = false,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** What the value means, shown and read aloud: "Green", "120%". */
  valueText: string;
  onChange: (value: number) => void;
  /** Paints the track, e.g. a colour wheel. */
  trackStyle?: CSSProperties;
  disabled?: boolean;
}) => (
  <div className={cn('flex flex-col gap-1', disabled && 'opacity-60')}>
    <div className="flex items-baseline justify-between gap-3">
      <label htmlFor={id} className="text-fg text-sm font-medium">
        {label}
      </label>
      <span aria-hidden className="text-muted text-sm tabular-nums">
        {valueText}
      </span>
    </div>
    <div className="relative flex min-h-11 items-center">
      {trackStyle ? (
        <span
          aria-hidden
          className="border-line-strong absolute inset-x-0 h-4 rounded-full border"
          style={trackStyle}
        />
      ) : null}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        className={cn(
          'accent-accent focus-visible:ring-accent relative h-11 w-full cursor-pointer rounded-md outline-none focus-visible:ring-2',
          trackStyle && 'range-on-track',
        )}
      />
    </div>
  </div>
);

/** One choice from a few, as cards: native radio buttons, so arrow keys and forms just work. */
export const ChoiceCards = <T extends string>({
  legend,
  hint,
  name,
  value,
  options,
  onChange,
  columns = 'sm:grid-cols-3',
}: {
  legend: string;
  hint?: string;
  name: string;
  value: T;
  options: { value: T; label: string; description?: string; visual?: ReactNode }[];
  onChange: (value: T) => void;
  columns?: string;
}) => (
  <fieldset className="flex flex-col gap-2">
    <legend className="text-fg text-sm font-medium">{legend}</legend>
    {hint ? <p className="text-subtle text-sm">{hint}</p> : null}
    <div className={cn('mt-1 grid gap-2', columns)}>
      {options.map((option) => (
        <label
          key={option.value}
          className="border-line-strong bg-surface has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:ring-accent flex min-h-11 cursor-pointer flex-col gap-2 rounded-md border-2 p-3 has-focus-visible:ring-2 has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-[var(--color-canvas)]"
        >
          <span className="flex items-center gap-2.5">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="accent-accent size-5 shrink-0 outline-none"
            />
            <span className="text-fg font-semibold">{option.label}</span>
          </span>
          {option.visual}
          {option.description ? (
            <span className="text-muted text-sm">{option.description}</span>
          ) : null}
        </label>
      ))}
    </div>
  </fieldset>
);

/** The bar at the bottom of a settings page: save, undo, and whether anything is unsaved. */
export const SaveBar = ({
  dirty,
  children,
  status,
}: {
  dirty: boolean;
  children: ReactNode;
  status?: string;
}) => (
  <div
    data-save-bar
    className="bg-canvas border-line shadow-depth sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-t-lg border px-4 py-3"
  >
    {children}
    <p className="text-muted text-sm" aria-live="polite">
      {status ?? (dirty ? 'Unsaved changes' : 'All changes saved')}
    </p>
  </div>
);
