import { ImageResponse } from 'next/og';

/**
 * Link-preview card for WhatsApp, Facebook, X and LinkedIn (recommendation 12).
 *
 * Satori renders this to a PNG, and it cannot read CSS variables, so the
 * palette below repeats the dark-theme tokens from globals.css as fixed
 * values: canvas oklch(0.16 0.02 260), accent oklch(0.72 0.17 240).
 */

export const OG_SIZE = { width: 1200, height: 630 };

const CANVAS = '#0b1020';
const ACCENT = '#38bdf8';
const FG = '#f5f7fb';
const MUTED = '#a5b0c6';
const GOLD = '#f2c46d';

export const renderOgCard = ({
  schoolName,
  eyebrow,
  title,
  footer,
}: {
  schoolName: string;
  eyebrow: string;
  title: string;
  footer: string;
}) =>
  new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: `radial-gradient(circle at 85% 20%, rgba(56,189,248,0.28), transparent 45%), radial-gradient(circle at 10% 90%, rgba(242,196,109,0.18), transparent 40%), ${CANVAS}`,
        color: FG,
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <svg width="64" height="72" viewBox="0 0 32 36">
          <path
            d="M16 1 L30 6 V17 C30 26 23.5 32.5 16 35 C8.5 32.5 2 26 2 17 V6 Z"
            fill="none"
            stroke={ACCENT}
            strokeWidth="2"
          />
          <circle cx="16" cy="14" r="4" fill={GOLD} />
          <path d="M9 26 C11 20 21 20 23 26" fill="none" stroke={GOLD} strokeWidth="2" />
        </svg>
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -0.5 }}>{schoolName}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            fontSize: 26,
            color: ACCENT,
            letterSpacing: 4,
            textTransform: 'uppercase',
            fontWeight: 600,
          }}
        >
          {eyebrow}
        </div>
        <div
          style={{
            fontSize: title.length > 70 ? 54 : 68,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: -1.5,
            maxWidth: 1000,
          }}
        >
          {title}
        </div>
      </div>
      <div style={{ fontSize: 26, color: MUTED }}>{footer}</div>
    </div>,
    OG_SIZE,
  );
