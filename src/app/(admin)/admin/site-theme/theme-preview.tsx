import { ArrowRight, GraduationCap } from 'lucide-react';
import type { CSSProperties } from 'react';

import { contrast, type Oklch } from '@/lib/site-theme/color';
import {
  buildDarkScheme,
  buildSunScheme,
  buildTokens,
  recipeFor,
  shapeEntries,
  tokenEntries,
  type SiteTheme,
} from '@/lib/site-theme/theme';
import { cn } from '@/lib/utils';

const vars = (entries: [string, string][]) => Object.fromEntries(entries) as CSSProperties;

/**
 * A small version of the website in the theme being edited. It sets the same
 * tokens the real pages use, so what shows here is what visitors get. A
 * picture of a page, not a page: nothing in it can be clicked or focused.
 */
export const ThemePreview = ({
  theme,
  mode,
  schoolName,
  motto,
  photo,
  logo,
}: {
  theme: SiteTheme;
  mode: 'light' | 'dark';
  schoolName: string;
  motto: string;
  photo: string;
  logo: string | null;
}) => {
  const recipe = recipeFor(theme);
  const button =
    'inline-flex min-h-9 items-center gap-1.5 rounded-(--radius-control) px-4 text-sm font-bold';
  return (
    <div
      role="img"
      aria-label={`Preview of the website in ${mode} mode`}
      className="bg-canvas text-fg border-line-strong overflow-hidden rounded-lg border"
      style={vars([
        ...tokenEntries(buildTokens(recipe, mode)),
        // Shape tokens are listed in full, so "round" undoes the page's own theme too.
        ['--radius-md', '1rem'],
        ['--radius-lg', '1.5rem'],
        ['--radius-control', '9999px'],
        ['--font-display', 'var(--font-jakarta), var(--font-inter), sans-serif'],
        ...shapeEntries(theme),
      ])}
    >
      <div aria-hidden>
        <div className="relative isolate p-3" style={vars(tokenEntries(buildDarkScheme(recipe)))}>
          {/* eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL */}
          <img src={photo} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
          <div className="from-ink/95 via-ink/80 to-ink/30 absolute inset-0 -z-10 bg-gradient-to-r" />
          <div
            className="bg-surface text-fg flex items-center justify-between gap-2 rounded-(--radius-control) py-1.5 pr-1.5 pl-4"
            style={vars(tokenEntries(buildTokens(recipe, mode)))}
          >
            <span className="font-display flex items-center gap-2 text-sm font-extrabold">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL
                <img src={logo} alt="" className="h-6 w-auto max-w-16 object-contain" />
              ) : (
                <span className="bg-accent-soft text-accent-text grid size-6 place-items-center rounded-full">
                  <GraduationCap size={16} strokeWidth={1.75} />
                </span>
              )}
              {schoolName}
            </span>
            <span className="bg-accent-soft text-fg rounded-(--radius-control) px-3 py-1.5 text-xs font-semibold">
              Admissions
            </span>
          </div>
          <div className="flex flex-col items-start gap-3 px-2 pt-8 pb-10">
            <span className="bg-sun text-on-sun rounded-full px-3 py-1 text-xs font-bold">
              Admissions open
            </span>
            <p className="font-display text-fg text-3xl leading-[1.2] font-extrabold tracking-tight">
              Where curious minds grow into{' '}
              <span className="bg-sun text-on-sun rounded-[0.18em] px-[0.12em]">
                confident leaders
              </span>
            </p>
            <p className="text-muted text-sm">{motto}</p>
            <span className={cn(button, 'bg-sun text-on-sun')}>
              Apply for admission <ArrowRight size={16} strokeWidth={2} />
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <p className="text-accent-text text-sm font-bold">Why families choose us</p>
          <p className="font-display text-fg text-xl font-extrabold tracking-tight">
            A school that measures what matters
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-accent text-on-accent flex flex-col gap-1 rounded-lg p-4">
              <span className="font-display text-3xl font-extrabold">96%</span>
              <span className="text-sm">earned five credits</span>
            </div>
            <div
              className="bg-sun flex flex-col gap-1 rounded-lg p-4"
              style={vars(tokenEntries(buildSunScheme(recipe)))}
            >
              <span className="text-fg font-bold">Three streams</span>
              <span className="text-muted text-sm">Science, Commercial and Humanities</span>
            </div>
          </div>
          <div className="bg-canvas-raised flex flex-col gap-2 rounded-lg p-4">
            <span className="text-fg font-semibold">Application reference</span>
            <span className="border-line-strong bg-surface text-subtle rounded-md border-2 px-3 py-2 text-sm">
              NHC-27-00123
            </span>
            <span className="flex flex-wrap gap-2">
              <span className={cn(button, 'bg-accent text-on-accent')}>Check status</span>
              <span className={cn(button, 'bg-surface border-line-strong text-fg border')}>
                Call us
              </span>
            </span>
            <span className="text-muted text-sm">
              Secondary text, and <span className="text-accent-text underline">a link</span>.
            </span>
          </div>
        </div>
        <div
          className="bg-ink text-fg flex items-center justify-between gap-2 px-4 py-3 text-xs"
          style={vars(tokenEntries(buildDarkScheme(recipe)))}
        >
          <span className="font-display font-extrabold">{schoolName}</span>
          <span className="text-gold font-semibold">{motto}</span>
        </div>
      </div>
    </div>
  );
};

/** The contrast the theme really has, so an administrator can see it was checked. */
export const contrastFacts = (theme: SiteTheme) => {
  const recipe = recipeFor(theme);
  const light = buildTokens(recipe, 'light');
  const dark = buildTokens(recipe, 'dark');
  const pick = (name: string, back: string) =>
    Math.min(
      contrast(light[name] as Oklch, light[back] as Oklch),
      contrast(dark[name] as Oklch, dark[back] as Oklch),
    );
  return [
    { label: 'Text', ratio: pick('muted', 'surface-strong') },
    { label: 'Links', ratio: pick('accent-text', 'surface-strong') },
    { label: 'Buttons', ratio: pick('on-accent', 'accent') },
    { label: 'Highlights', ratio: pick('on-sun', 'sun') },
  ];
};
