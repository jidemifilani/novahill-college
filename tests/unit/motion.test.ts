import { describe, expect, it } from 'vitest';

import { SWIPE, shouldCommitSwipe } from '@/lib/motion';

describe('swipe decision (lightbox and sheets)', () => {
  it('commits a long drag or a fast flick, in the direction of travel', () => {
    expect(shouldCommitSwipe(-SWIPE.distance, 0)).toBe(1);
    expect(shouldCommitSwipe(SWIPE.distance, 0)).toBe(-1);
    // A short but fast flick still counts.
    expect(shouldCommitSwipe(-20, -SWIPE.velocity)).toBe(1);
    expect(shouldCommitSwipe(20, SWIPE.velocity)).toBe(-1);
  });

  it('springs back from a small, slow drag', () => {
    expect(shouldCommitSwipe(-30, -100)).toBe(0);
    expect(shouldCommitSwipe(30, 100)).toBe(0);
    expect(shouldCommitSwipe(0, 0)).toBe(0);
  });
});
