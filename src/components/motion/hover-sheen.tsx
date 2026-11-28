'use client';

/**
 * The holographic hover ripple from the design brief: a soft light that
 * follows a mouse pointer across a card. It only writes two CSS variables,
 * so React never re-renders and no animation library is needed. Touch and
 * pen get nothing (no hover there).
 *
 * Place it inside a `relative isolate group` card: it sits above the card
 * background and below its content, and never takes pointer events.
 */
export const HoverSheen = () => (
  <span
    aria-hidden
    className="hover-sheen pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
    ref={(node) => {
      const card = node?.parentElement;
      if (!node || !card) return;
      const move = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse') return;
        const box = card.getBoundingClientRect();
        node.style.setProperty('--sheen-x', `${event.clientX - box.left}px`);
        node.style.setProperty('--sheen-y', `${event.clientY - box.top}px`);
      };
      card.addEventListener('pointermove', move);
      return () => card.removeEventListener('pointermove', move);
    }}
  />
);
