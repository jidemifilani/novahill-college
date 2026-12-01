import { ImageResponse } from 'next/og';

import type { themeHex } from '@/lib/site-theme/theme';

/**
 * Link-preview card for WhatsApp, Facebook, X and LinkedIn (recommendation 12).
 *
 * Satori renders this to a PNG, and it cannot read CSS variables, so the
 * site theme's colours come in as fixed values (themeHex).
 */

export const OG_SIZE = { width: 1200, height: 630 };

type CardColours = ReturnType<typeof themeHex>;

export const renderOgCard = ({
  schoolName,
  eyebrow,
  title,
  footer,
  colours,
  logo,
}: {
  schoolName: string;
  eyebrow: string;
  title: string;
  footer: string;
  colours: CardColours;
  /** The school's logo, or null for the drawn crest. */
  logo: { src: string; width: number; height: number } | null;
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
        background: colours.forest,
        color: colours.textOnDark,
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        {logo ? (
          // On white, because a logo may be any colour.
          <div style={{ display: 'flex', padding: 10, borderRadius: 16, background: '#ffffff' }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG */}
            <img src={logo.src} width={logo.width} height={logo.height} />
          </div>
        ) : (
          <svg width="64" height="72" viewBox="0 0 32 36">
            <path
              d="M16 1 L30 6 V17 C30 26 23.5 32.5 16 35 C8.5 32.5 2 26 2 17 V6 Z"
              fill="none"
              stroke={colours.brandOnDark}
              strokeWidth="2"
            />
            <circle cx="16" cy="14" r="4" fill={colours.highlight} />
            <path
              d="M9 26 C11 20 21 20 23 26"
              fill="none"
              stroke={colours.highlight}
              strokeWidth="2"
            />
          </svg>
        )}
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -0.5 }}>{schoolName}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            fontSize: 26,
            color: colours.highlight,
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
      <div style={{ fontSize: 26, color: colours.mutedOnDark }}>{footer}</div>
    </div>,
    OG_SIZE,
  );
