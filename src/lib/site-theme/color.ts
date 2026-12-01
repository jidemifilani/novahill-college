/**
 * Colour arithmetic for site themes. Pure and dependency-free, so the theme
 * editor's live preview and the server compute exactly the same shades.
 *
 * Colours are OKLCH (as everywhere in globals.css). Contrast is measured the
 * way WCAG 2 defines it, on the sRGB colour a screen really shows: a colour
 * outside sRGB first has its chroma reduced until it fits.
 */

export type Oklch = { l: number; c: number; h: number; a?: number };
type Rgb = [number, number, number];

const toLinearRgb = ({ l, c, h }: Oklch): Rgb => {
  const hue = (h * Math.PI) / 180;
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
};

const inGamut = (rgb: Rgb) => rgb.every((value) => value >= -0.0005 && value <= 1.0005);

/** The same colour with just enough chroma removed to fit in sRGB. */
export const fit = (color: Oklch): Oklch => {
  if (inGamut(toLinearRgb(color))) return color;
  let low = 0;
  let high = color.c;
  for (let step = 0; step < 18; step += 1) {
    const middle = (low + high) / 2;
    if (inGamut(toLinearRgb({ ...color, c: middle }))) low = middle;
    else high = middle;
  }
  return { ...color, c: low };
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const encode = (value: number) =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
const decode = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** Gamma-encoded sRGB, 0 to 1. */
const toSrgb = (color: Oklch): Rgb =>
  toLinearRgb(fit(color)).map((value) => encode(clamp01(value))) as Rgb;

const luminanceOf = ([r, g, b]: Rgb) =>
  0.2126 * decode(r) + 0.7152 * decode(g) + 0.0722 * decode(b);

/** A translucent colour painted over an opaque one (browsers blend in sRGB). */
const over = (top: Oklch, bottom: Oklch): Rgb => {
  const alpha = top.a ?? 1;
  const [r, g, b] = toSrgb(top);
  const [br, bg, bb] = toSrgb(bottom);
  return [r * alpha + br * (1 - alpha), g * alpha + bg * (1 - alpha), b * alpha + bb * (1 - alpha)];
};

/**
 * WCAG contrast of text on a background. A translucent background needs the
 * opaque colour behind it.
 */
export const contrast = (text: Oklch, background: Oklch, behind: Oklch = background): number => {
  const one = luminanceOf(toSrgb(text));
  const two = luminanceOf(over(background, { ...behind, a: 1 }));
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
};

const round = (value: number, places: number) => Number(value.toFixed(places));

export const css = (color: Oklch): string => {
  const { l, c, h } = fit(color);
  const alpha = color.a === undefined || color.a === 1 ? '' : ` / ${round(color.a, 3)}`;
  return `oklch(${round(l, 4)} ${round(c, 4)} ${round(h, 2)}${alpha})`;
};

/** For places that cannot read OKLCH: PNG icons, link cards, the browser bar. */
export const hex = (color: Oklch): string =>
  `#${toSrgb(color)
    .map((value) =>
      Math.round(value * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/**
 * Moves a colour's lightness one way until every check passes. `direction`
 * -1 darkens, 1 lightens.
 */
export const solve = (
  start: Oklch,
  direction: -1 | 1,
  passes: (color: Oklch) => boolean,
): Oklch => {
  let color = start;
  for (let step = 0; step < 180 && !passes(color); step += 1) {
    const l = color.l + direction * 0.005;
    if (l <= 0.02 || l >= 0.995) break;
    color = { ...color, l };
  }
  return color;
};
