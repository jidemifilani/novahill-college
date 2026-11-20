'use client';

import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react';

type TriggerProps = {
  onClick?: (event: SyntheticEvent) => void;
  onPointerEnter?: (event: SyntheticEvent) => void;
  onFocus?: (event: SyntheticEvent) => void;
};

/**
 * Wires a trigger element to a lazily loaded overlay: click opens it, and
 * hover or focus pre-warms its code so it is usually ready before the click.
 * The trigger keeps any handlers it already had.
 */
export const wireTrigger = (
  trigger: ReactNode,
  { open, onOpen, warm }: { open: boolean; onOpen: () => void; warm: () => void },
): ReactNode => {
  if (!isValidElement<TriggerProps>(trigger)) return trigger;
  const element = trigger as ReactElement<TriggerProps & Record<string, unknown>>;
  return cloneElement(element, {
    'aria-haspopup': 'dialog',
    'aria-expanded': open,
    onClick: (event: SyntheticEvent) => {
      element.props.onClick?.(event);
      // Safari does not focus a button on click; focus it so it can get focus back on close.
      (event.currentTarget as HTMLElement | null)?.focus?.();
      onOpen();
    },
    onPointerEnter: (event: SyntheticEvent) => {
      element.props.onPointerEnter?.(event);
      warm();
    },
    onFocus: (event: SyntheticEvent) => {
      element.props.onFocus?.(event);
      warm();
    },
  });
};
