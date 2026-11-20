import { cn } from '@/lib/utils';

/**
 * Generative cover art: a deterministic "neural network" constellation drawn
 * from a seed string (CLAUDE.md section 11: quantum and neural-network
 * visuals). It replaces stock photography until the school supplies its own
 * photos, costs a few hundred bytes of SVG, and never shifts layout because
 * the aspect ratio is fixed by the parent.
 *
 * Colours come from CSS variables, so the art follows the theme and the
 * ambient hue. It is decorative and hidden from assistive technology.
 */

const hashSeed = (seed: string): number => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const prng = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const HoloArt = ({
  seed,
  className,
  density = 14,
}: {
  seed: string;
  className?: string;
  density?: number;
}) => {
  const rand = prng(hashSeed(seed));
  const nodes = Array.from({ length: density }, () => ({
    x: 20 + rand() * 360,
    y: 20 + rand() * 185,
    r: 1.5 + rand() * 3.5,
  }));
  const edges: [number, number][] = [];
  nodes.forEach((a, i) => {
    nodes.forEach((b, j) => {
      if (j <= i) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < 95) edges.push([i, j]);
    });
  });
  const blobX = 80 + rand() * 240;
  const blobY = 40 + rand() * 140;
  const tilt = Math.round(rand() * 360);
  const gradientId = `holo-${hashSeed(seed).toString(36)}`;

  return (
    <svg
      aria-hidden
      viewBox="0 0 400 225"
      preserveAspectRatio="xMidYMid slice"
      className={cn('block h-full w-full', className)}
    >
      <defs>
        <radialGradient id={`${gradientId}-a`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gradientId}-b`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--color-gold)" stopOpacity="0.4" />
          <stop offset="100%" stopColor="var(--color-gold)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${gradientId}-c`} gradientTransform={`rotate(${tilt} .5 .5)`}>
          <stop offset="0%" stopColor="var(--color-surface-strong)" />
          <stop offset="100%" stopColor="var(--color-canvas)" />
        </linearGradient>
      </defs>
      <rect width="400" height="225" fill={`url(#${gradientId}-c)`} />
      <ellipse cx={blobX} cy={blobY} rx="150" ry="110" fill={`url(#${gradientId}-a)`} />
      <ellipse cx={400 - blobX} cy={225 - blobY} rx="120" ry="90" fill={`url(#${gradientId}-b)`} />
      <g stroke="var(--color-accent-text)" strokeOpacity="0.32" strokeWidth="0.8">
        {edges.map(([a, b]) => {
          const from = nodes[a];
          const to = nodes[b];
          return from && to ? (
            <line key={`${a}-${b}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          ) : null;
        })}
      </g>
      <g fill="var(--color-fg)">
        {nodes.map((node, index) => (
          <circle
            key={index}
            cx={node.x}
            cy={node.y}
            r={node.r}
            fillOpacity={0.35 + (index % 3) * 0.2}
          />
        ))}
      </g>
    </svg>
  );
};
