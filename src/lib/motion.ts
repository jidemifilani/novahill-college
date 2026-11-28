/**
 * Motion tokens (CLAUDE.md section 2), shared by every Motion component so
 * the whole site moves with one voice. Durations follow the timing budget:
 * press 120-180 ms, state change 200-280 ms, view 300-450 ms.
 */

/** --ease-out-expo: enters. */
export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
/** --ease-in-out-quint: morphs. */
export const EASE_IN_OUT_QUINT = [0.83, 0, 0.17, 1] as const;

/** Physical feel for drags and sheets: settles fast, overshoots a little. */
export const SPRING_SNAP = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;
/** Shared-element morphs (the nav pill): smooth, no visible bounce. */
export const SPRING_MORPH = { type: 'spring', stiffness: 380, damping: 34 } as const;

export const DURATION = { press: 0.15, state: 0.24, view: 0.42 } as const;

/** Swipe thresholds: a flick or a drag past a quarter of the width commits. */
export const SWIPE = { distance: 80, velocity: 450 } as const;

export const shouldCommitSwipe = (offset: number, velocity: number): -1 | 0 | 1 => {
  if (offset <= -SWIPE.distance || velocity <= -SWIPE.velocity) return 1;
  if (offset >= SWIPE.distance || velocity >= SWIPE.velocity) return -1;
  return 0;
};
