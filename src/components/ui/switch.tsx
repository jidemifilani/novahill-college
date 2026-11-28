import type { ReactNode } from 'react';

/**
 * On/off switch: the WAI-ARIA switch pattern on a native button, so Space and
 * Enter toggle it. Kept in its own module so a page that only needs a switch
 * (the footer's low-data toggle) does not download the whole form toolkit.
 */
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
