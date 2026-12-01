'use client';

import { CircleCheck, Eye, RotateCcw, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { ImagePickerField } from '@/components/admin/content/image-picker';
import type { LibraryImage } from '@/components/admin/content/picture-types';
import { thumbnailUrl as thumbnail } from '@/components/admin/content/thumbnail';
import { ChoiceCards, RangeField, SaveBar } from '@/components/admin/controls';
import { Button, buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Switch } from '@/components/ui/switch';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';
import { css } from '@/lib/site-theme/color';
import {
  buildTokens,
  DEFAULT_SITE_THEME,
  recipeFor,
  shapeEntries,
  THEME_CHOICES,
  THEME_PRESETS,
  type SiteTheme,
} from '@/lib/site-theme/theme';
import { cn } from '@/lib/utils';

import { contrastFacts, ThemePreview } from './theme-preview';

const HUE_NAMES: [number, string][] = [
  [15, 'Rose'],
  [45, 'Red'],
  [70, 'Orange'],
  [105, 'Yellow'],
  [135, 'Lime'],
  [165, 'Green'],
  [195, 'Teal'],
  [230, 'Sky blue'],
  [275, 'Blue'],
  [305, 'Violet'],
  [335, 'Purple'],
  [361, 'Pink'],
];
const hueName = (hue: number) => HUE_NAMES.find(([limit]) => hue < limit)?.[1] ?? 'Pink';

const wheel = (lightness: number, chroma: number) => ({
  backgroundImage: `linear-gradient(to right, ${Array.from({ length: 13 }, (_, step) =>
    css({ l: lightness, c: chroma, h: Math.min(359, step * 30) }),
  ).join(', ')})`,
});

/** The theme's own colours, as dots beside its name. */
const Swatches = ({ theme }: { theme: SiteTheme }) => {
  const tokens = buildTokens(recipeFor(theme), 'light');
  return (
    <span aria-hidden className="flex overflow-hidden rounded-md">
      {['forest', 'accent', 'sun', 'canvas-raised'].map((name) => (
        <span
          key={name}
          className="h-8 flex-1"
          style={{ backgroundColor: css(tokens[name] ?? { l: 1, c: 0, h: 0 }) }}
        />
      ))}
    </span>
  );
};

/** A card and a button with the corners a choice gives them. */
const CornerSample = ({ theme }: { theme: SiteTheme }) => {
  const shape = Object.fromEntries(shapeEntries(theme));
  return (
    <span
      aria-hidden
      className="bg-canvas border-line-strong flex h-20 items-end border p-3"
      style={{ borderRadius: shape['--radius-lg'] ?? '1.5rem' }}
    >
      <span
        className="bg-accent block h-7 w-20"
        style={{ borderRadius: shape['--radius-control'] ?? '9999px' }}
      />
    </span>
  );
};

export const ThemeEditor = ({
  initial,
  library: initialLibrary,
  canUpload,
  schoolName,
  motto,
  photo,
}: {
  initial: SiteTheme;
  /** Uploaded pictures only: a logo is never one of the built-in photos. */
  library: LibraryImage[];
  canUpload: boolean;
  schoolName: string;
  motto: string;
  photo: string;
}) => {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [theme, setTheme] = useState(initial);
  const [library, setLibrary] = useState(initialLibrary);
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | undefined>();
  const alert = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(theme) !== JSON.stringify(saved);
  const set = (patch: Partial<SiteTheme>) => {
    setError(null);
    setTheme((current) => ({ ...current, ...patch }));
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    setBusy(true);
    setError(null);
    setLogoError(undefined);
    try {
      const { siteThemeSchema } = await import('@/lib/validation/site-theme');
      const parsed = siteThemeSchema.safeParse(theme);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Check the theme and try again.');
      }
      const next = await api.put<SiteTheme>('/api/admin/site-theme', parsed.data);
      setSaved(next);
      setTheme(next);
      toast.success('Theme saved', { description: 'The whole site has changed to it.' });
      router.refresh();
    } catch (problem) {
      if (problem instanceof ApiError && problem.byField.logo) setLogoError(problem.byField.logo);
      setError(toErrorMessage(problem));
      requestAnimationFrame(() => alert.current?.focus());
    } finally {
      setBusy(false);
    }
  };

  const custom = theme.preset === 'custom';
  const logoImage = library.find((image) => image.ref === theme.logo);
  const strengthChroma = recipeFor(theme).brandChroma;

  return (
    <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr] xl:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        {error ? (
          <InlineAlert ref={alert} tone="danger" title="Not saved">
            {error}
          </InlineAlert>
        ) : null}
        <Card as="section" aria-labelledby="theme-colours" className="flex flex-col gap-5">
          <h2 id="theme-colours" className="text-fg text-lg font-semibold">
            Colours
          </h2>
          <ChoiceCards
            legend="Theme"
            hint="Every theme has a light and a dark version, and readable text in both."
            name="preset"
            value={theme.preset}
            columns="sm:grid-cols-2"
            options={THEME_CHOICES.map((key) =>
              key === 'custom'
                ? {
                    value: key,
                    label: 'Your own colours',
                    description: 'Choose them on the sliders below.',
                    visual: <Swatches theme={{ ...theme, preset: 'custom' }} />,
                  }
                : {
                    value: key,
                    label: THEME_PRESETS[key].label,
                    description: THEME_PRESETS[key].description,
                    visual: <Swatches theme={{ ...theme, preset: key }} />,
                  },
            )}
            onChange={(preset) =>
              // Starting from your own colours keeps the theme you were looking at.
              set(
                preset === 'custom' && theme.preset !== 'custom'
                  ? {
                      preset,
                      brandHue: Math.round(recipeFor(theme).brandHue) % 360,
                      accentHue: Math.round(recipeFor(theme).accentHue) % 360,
                    }
                  : { preset },
              )
            }
          />
          {custom ? (
            <div className="border-line flex flex-col gap-4 border-t pt-5">
              <RangeField
                id="brand-hue"
                label="Main colour"
                value={theme.brandHue}
                min={0}
                max={359}
                valueText={hueName(theme.brandHue)}
                trackStyle={wheel(0.53, strengthChroma)}
                onChange={(brandHue) => set({ brandHue })}
              />
              <RangeField
                id="accent-hue"
                label="Highlight colour"
                value={theme.accentHue}
                min={0}
                max={359}
                valueText={hueName(theme.accentHue)}
                trackStyle={wheel(0.86, 0.15)}
                onChange={(accentHue) => set({ accentHue })}
              />
              <ChoiceCards
                legend="Strength of the main colour"
                name="strength"
                value={theme.strength}
                options={[
                  { value: 'soft', label: 'Soft' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'vivid', label: 'Vivid' },
                ]}
                onChange={(strength) => set({ strength })}
              />
            </div>
          ) : null}
          <div className="bg-success-soft rounded-md p-4" aria-live="polite">
            <p className="text-fg flex items-center gap-2 text-sm font-semibold">
              <CircleCheck
                aria-hidden
                size={16}
                strokeWidth={1.75}
                className="text-success shrink-0"
              />
              Easy to read: every pairing passes the AA standard (4.5 to 1).
            </p>
            <dl className="text-muted mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {contrastFacts(theme).map((fact) => (
                <div key={fact.label} className="flex gap-1.5">
                  <dt>{fact.label}</dt>
                  <dd className="text-fg font-semibold tabular-nums">
                    {fact.ratio.toFixed(1)} to 1
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setTheme({ ...DEFAULT_SITE_THEME, logo: theme.logo });
                toast.success('The original theme is in the preview. Save to use it.');
              }}
            >
              <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Back to the original theme
            </Button>
          </div>
        </Card>

        <Card as="section" aria-labelledby="theme-logo" className="flex flex-col gap-5">
          <h2 id="theme-logo" className="text-fg text-lg font-semibold">
            Logo
          </h2>
          <ImagePickerField
            id="theme-logo-picture"
            label="School logo"
            optional
            contain
            hint="A PNG or WebP with a clear background looks best. Without one, the site draws a crest in the theme's colours. It appears in the header, footer, sign-in pages, receipts, offer letters and the browser tab."
            value={theme.logo}
            onChange={(logo) => set({ logo })}
            error={logoError}
            library={library}
            onLibraryChange={setLibrary}
            canUpload={canUpload}
          />
        </Card>

        <Card as="section" aria-labelledby="theme-shape" className="flex flex-col gap-5">
          <h2 id="theme-shape" className="text-fg text-lg font-semibold">
            Fonts and shape
          </h2>
          <ChoiceCards
            legend="Heading font"
            hint="All three have the naira sign and the Yoruba letters."
            name="font"
            value={theme.font}
            options={[
              {
                value: 'modern',
                label: 'Modern',
                description: 'Plus Jakarta Sans',
                visual: (
                  <span
                    aria-hidden
                    className="text-fg text-2xl font-extrabold"
                    style={{ fontFamily: 'var(--font-jakarta)' }}
                  >
                    Ẹ̀kọ́ ₦485
                  </span>
                ),
              },
              {
                value: 'clean',
                label: 'Clean',
                description: 'Inter',
                visual: (
                  <span
                    aria-hidden
                    className="text-fg text-2xl font-extrabold"
                    style={{ fontFamily: 'var(--font-inter)' }}
                  >
                    Ẹ̀kọ́ ₦485
                  </span>
                ),
              },
              {
                value: 'classic',
                label: 'Classic',
                description: 'Source Serif',
                visual: (
                  <span
                    aria-hidden
                    className="text-fg text-2xl font-extrabold"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    Ẹ̀kọ́ ₦485
                  </span>
                ),
              },
            ]}
            onChange={(font) => set({ font })}
          />
          <ChoiceCards
            legend="Corners"
            name="corners"
            value={theme.corners}
            options={(
              [
                ['round', 'Round'],
                ['gentle', 'Gentle'],
                ['square', 'Square'],
              ] as const
            ).map(([value, label]) => ({
              value,
              label,
              visual: <CornerSample theme={{ ...theme, corners: value }} />,
            }))}
            onChange={(corners) => set({ corners })}
          />
        </Card>

        <Card as="section" aria-labelledby="theme-behaviour" className="flex flex-col gap-5">
          <h2 id="theme-behaviour" className="text-fg text-lg font-semibold">
            Light, dark and motion
          </h2>
          <ChoiceCards
            legend="What new visitors see"
            name="mode"
            value={theme.mode}
            options={[
              { value: 'device', label: 'Match their device', description: 'Recommended' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            onChange={(value) => set({ mode: value })}
          />
          <Switch
            id="theme-switch"
            checked={theme.visitorsCanSwitch}
            onCheckedChange={(visitorsCanSwitch) => set({ visitorsCanSwitch })}
            label="Visitors can switch between light and dark"
            description="Shows the light/dark button in the header."
          />
          <ChoiceCards
            legend="Home page motion"
            name="motion"
            value={theme.motion}
            columns="sm:grid-cols-2"
            options={[
              {
                value: 'full',
                label: 'Scroll story',
                description: 'Sections slide over each other, linked by the travelling line.',
              },
              {
                value: 'calm',
                label: 'Calm',
                description: 'The page simply scrolls. Also kinder to older phones.',
              },
            ]}
            onChange={(motion) => set({ motion })}
          />
          <p className="text-muted text-sm">
            Visitors who ask their device for less motion or more contrast always get it, whatever
            is chosen here.
          </p>
        </Card>

        <SaveBar dirty={dirty}>
          <Button type="button" onClick={save} loading={busy} disabled={!dirty}>
            Save theme
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || busy}
            onClick={() => setTheme(saved)}
          >
            <Undo2 aria-hidden size={16} strokeWidth={1.75} /> Undo changes
          </Button>
          <a href="#theme-preview-box" className={cn(buttonClasses('ghost', 'md'), 'xl:hidden')}>
            <Eye aria-hidden size={16} strokeWidth={1.75} /> Preview
          </a>
        </SaveBar>
      </div>

      <section
        id="theme-preview-box"
        aria-labelledby="theme-preview"
        className="flex scroll-mt-24 flex-col gap-3 xl:sticky xl:top-24"
      >
        <h2 id="theme-preview" className="text-fg text-lg font-semibold">
          Preview
        </h2>
        <p className="text-muted text-sm">Nothing changes for visitors until you save.</p>
        <ChoiceCards
          legend="Show the preview in"
          name="preview-mode"
          value={mode}
          columns="grid-cols-2"
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          onChange={setMode}
        />
        <ThemePreview
          theme={theme}
          mode={mode}
          schoolName={schoolName}
          motto={motto}
          photo={photo}
          logo={logoImage ? thumbnail(logoImage.src, 256) : null}
        />
      </section>
    </div>
  );
};
