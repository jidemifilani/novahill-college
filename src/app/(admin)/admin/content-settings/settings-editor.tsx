'use client';

import { ArrowDown, ArrowRight, ArrowUp, Megaphone, RotateCcw, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { ImagePickerField } from '@/components/admin/content/image-picker';
import type { LibraryImage } from '@/components/admin/content/picture-types';
import { ChoiceCards, SaveBar } from '@/components/admin/controls';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { TONE_CLASSES } from '@/components/site/announcement-tones';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import {
  announcementStatus,
  DEFAULT_CONTENT_SETTINGS,
  HOME_SECTIONS,
  SOCIAL_KEYS,
  SOCIAL_NETWORKS,
  type ContentSettings,
} from '@/lib/content-settings';
import { cn } from '@/lib/utils';

const id = (path: string) => `cs-${path.replaceAll('.', '-')}`;

const ANNOUNCEMENT_STATUS = {
  off: 'Not shown.',
  waiting: 'Not shown yet: it starts on its first day.',
  ended: 'Not shown: its last day has passed.',
  showing: 'Shown on every public page.',
} as const;

const moved = <T,>(items: T[], from: number, to: number): T[] => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
};

/** A list whose items can be shown or hidden and moved with buttons (no dragging needed). */
const OrderedList = <T extends { visible: boolean }>({
  items,
  name,
  keyOf,
  labelOf,
  hintOf,
  onChange,
  children,
}: {
  items: T[];
  name: string;
  keyOf: (item: T) => string;
  labelOf: (item: T) => string;
  hintOf?: (item: T) => string;
  onChange: (items: T[]) => void;
  children?: (item: T, index: number) => ReactNode;
}) => {
  const [said, setSaid] = useState('');
  const move = (from: number, to: number) => {
    const item = items[from];
    onChange(moved(items, from, to));
    if (item) setSaid(`${labelOf(item)} is now ${to + 1} of ${items.length}`);
  };
  return (
    <>
      <ol className="flex flex-col gap-2">
        {items.map((item, index) => {
          const label = labelOf(item);
          return (
            <li
              key={keyOf(item)}
              className="border-line-strong bg-surface flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border p-3"
            >
              <span
                aria-hidden
                className="bg-surface-strong text-muted grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums"
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 basis-52">
                <Switch
                  id={id(`${name}-${keyOf(item)}`)}
                  checked={item.visible}
                  onCheckedChange={(visible) =>
                    onChange(
                      items.map((other, at) => (at === index ? { ...other, visible } : other)),
                    )
                  }
                  label={label}
                  {...(hintOf ? { description: hintOf(item) } : {})}
                />
              </div>
              {children?.(item, index)}
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Move ${label} up`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Move ${label} down`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </>
  );
};

export const SettingsEditor = ({
  initial,
  library: initialLibrary,
}: {
  initial: ContentSettings;
  /** Uploaded pictures only, for the link preview. */
  library: LibraryImage[];
}) => {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [library, setLibrary] = useState(initialLibrary);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const set = (patch: Partial<ContentSettings>) =>
    setValue((current) => ({ ...current, ...patch }));
  const setAnnouncement = (patch: Partial<ContentSettings['announcement']>) =>
    set({ announcement: { ...value.announcement, ...patch } });
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback((path: string, error: { message: string }) =>
      setErrors((current) => ({ ...current, [path]: error.message })),
    );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    reset();
    setErrors({});
    setBusy(true);
    try {
      const { contentSettingsSchema } = await import('@/lib/validation/content-settings');
      const parsed = contentSettingsSchema.safeParse(value);
      if (!parsed.success) {
        const found: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const path = issue.path.map(String).join('.');
          found[path] ??= issue.message;
        }
        setErrors(found);
        onInvalid(
          Object.fromEntries(
            Object.entries(found).map(([path, message]) => [path, { type: 'custom', message }]),
          ),
        );
        return;
      }
      const next = await api.put<ContentSettings>('/api/admin/content-settings', parsed.data);
      setSaved(next);
      setValue(next);
      toast.success('Content settings saved', {
        description: 'Visitors see the changes straight away.',
      });
      router.refresh();
    } catch (problem) {
      onServerError(problem);
    } finally {
      setBusy(false);
    }
  };

  const { announcement, footer, sharing } = value;
  return (
    <form noValidate onSubmit={save} className="flex max-w-4xl flex-col gap-6">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}

      <Card>
        <ChoiceCards
          legend="Who the website is for"
          name="visibility"
          value={value.visibility}
          columns="sm:grid-cols-2"
          options={[
            {
              value: 'demo',
              label: 'Demonstration',
              description: 'Hidden from search engines, with a notice on every public page.',
            },
            {
              value: 'public',
              label: 'Open to the public',
              description: 'Listed by search engines. Finish the launch checklist first.',
            },
          ]}
          onChange={(visibility) => set({ visibility })}
        />
      </Card>

      <Card as="section" aria-labelledby="cs-announcement-title" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="cs-announcement-title" className="text-fg text-lg font-semibold">
            Announcement bar
          </h2>
          <p className="text-muted text-sm">
            One line at the very top of every public page, for example an open day or a closure.
          </p>
        </div>
        <Switch
          id={id('announcement.enabled')}
          checked={announcement.enabled}
          onCheckedChange={(enabled) => setAnnouncement({ enabled })}
          label="Show the announcement"
        />
        <Field
          id={id('announcement.text')}
          label="Announcement"
          required={announcement.enabled}
          hint={`${announcement.text.length} of 160 characters.`}
          error={errors['announcement.text']}
        >
          <Input
            value={announcement.text}
            maxLength={160}
            onChange={(event) => setAnnouncement({ text: event.target.value })}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('announcement.linkLabel')}
            label="Link words"
            hint="Optional, e.g. See the dates"
            error={errors['announcement.linkLabel']}
          >
            <Input
              value={announcement.linkLabel}
              maxLength={40}
              onChange={(event) => setAnnouncement({ linkLabel: event.target.value })}
            />
          </Field>
          <Field
            id={id('announcement.linkHref')}
            label="Link address"
            hint="A page here, like /admissions, or https://…"
            error={errors['announcement.linkHref']}
          >
            <Input
              value={announcement.linkHref}
              maxLength={300}
              inputMode="url"
              onChange={(event) => setAnnouncement({ linkHref: event.target.value })}
            />
          </Field>
          <Field
            id={id('announcement.startsOn')}
            label="First day"
            hint="Empty: straight away"
            error={errors['announcement.startsOn']}
          >
            <Input
              type="date"
              value={announcement.startsOn}
              onChange={(event) => setAnnouncement({ startsOn: event.target.value })}
            />
          </Field>
          <Field
            id={id('announcement.endsOn')}
            label="Last day"
            hint="Empty: until you turn it off"
            error={errors['announcement.endsOn']}
          >
            <Input
              type="date"
              value={announcement.endsOn}
              onChange={(event) => setAnnouncement({ endsOn: event.target.value })}
            />
          </Field>
        </div>
        <ChoiceCards
          legend="Colour"
          name="announcement-tone"
          value={announcement.tone}
          options={[
            {
              value: 'highlight',
              label: 'Highlight',
              visual: <span aria-hidden className="bg-sun block h-4 rounded-sm" />,
            },
            {
              value: 'brand',
              label: 'Main colour',
              visual: <span aria-hidden className="bg-accent block h-4 rounded-sm" />,
            },
            {
              value: 'dark',
              label: 'Dark',
              visual: <span aria-hidden className="bg-ink block h-4 rounded-sm" />,
            },
          ]}
          onChange={(tone) => setAnnouncement({ tone })}
        />
        <div className="flex flex-col gap-2">
          <p className="text-fg text-sm font-medium" aria-live="polite">
            Preview{' '}
            <span className="text-muted font-normal">
              {ANNOUNCEMENT_STATUS[announcementStatus(announcement)]}
            </span>
          </p>
          <p
            className={cn(
              'flex min-h-12 flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-md px-4 py-2 text-center text-[0.9375rem]',
              TONE_CLASSES[announcement.tone],
            )}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Megaphone aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
              {announcement.text.trim() || 'Your announcement appears here'}
            </span>
            {announcement.linkLabel.trim() ? (
              <span className="inline-flex items-center gap-1.5 font-bold underline decoration-2 underline-offset-4">
                {announcement.linkLabel} <ArrowRight aria-hidden size={16} strokeWidth={2} />
              </span>
            ) : null}
          </p>
        </div>
      </Card>

      <Card as="section" aria-labelledby="cs-home-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="cs-home-title" className="text-fg text-lg font-semibold">
            Home page sections
          </h2>
          <p className="text-muted text-sm">
            Show, hide and reorder what comes after the photo at the top. Their words and pictures
            are under Website pages.
          </p>
        </div>
        <OrderedList
          items={value.homeSections}
          name="homeSections"
          keyOf={(item) => item.key}
          labelOf={(item) => HOME_SECTIONS[item.key].label}
          hintOf={(item) => HOME_SECTIONS[item.key].hint}
          onChange={(homeSections) => set({ homeSections })}
        />
        {errors.homeSections ? (
          <p id={id('homeSections')} className="text-danger text-sm font-medium">
            {errors.homeSections}
          </p>
        ) : null}
      </Card>

      <Card as="section" aria-labelledby="cs-menu-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="cs-menu-title" className="text-fg text-lg font-semibold">
            Menu
          </h2>
          <p className="text-muted text-sm">
            The header and footer menus. A hidden page can still be opened by its address and found
            by search.
          </p>
        </div>
        <OrderedList
          items={value.menu}
          name="menu"
          keyOf={(item) => item.href}
          labelOf={(item) => item.label || item.href}
          hintOf={(item) => item.href}
          onChange={(menu) => set({ menu })}
        >
          {(item, index) => (
            <div className="basis-44">
              <Field
                id={id(`menu.${index}.label`)}
                label={`Name for ${item.href}`}
                error={errors[`menu.${index}.label`]}
              >
                <Input
                  value={item.label}
                  maxLength={18}
                  onChange={(event) =>
                    set({
                      menu: value.menu.map((other, at) =>
                        at === index ? { ...other, label: event.target.value } : other,
                      ),
                    })
                  }
                />
              </Field>
            </div>
          )}
        </OrderedList>
        {errors.menu ? (
          <p id={id('menu')} className="text-danger text-sm font-medium">
            {errors.menu}
          </p>
        ) : null}
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => {
              set({
                homeSections: DEFAULT_CONTENT_SETTINGS.homeSections,
                menu: DEFAULT_CONTENT_SETTINGS.menu,
              });
              toast.success('The original sections and menu are back. Save to keep them.');
            }}
          >
            <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Back to the original sections and
            menu
          </Button>
        </div>
      </Card>

      <Card as="section" aria-labelledby="cs-footer-title" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="cs-footer-title" className="text-fg text-lg font-semibold">
            Footer and social media
          </h2>
          <p className="text-muted text-sm">
            The address, phone and email come from School settings.
          </p>
        </div>
        <Field
          id={id('footer.note')}
          label="Footer note"
          hint="Optional. A sentence about the school, under the motto."
          error={errors['footer.note']}
        >
          <Textarea
            rows={2}
            maxLength={240}
            value={footer.note}
            onChange={(event) => set({ footer: { ...footer, note: event.target.value } })}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          {SOCIAL_KEYS.map((network) => (
            <Field
              key={network}
              id={id(`footer.${network}`)}
              label={SOCIAL_NETWORKS[network].label}
              error={errors[`footer.${network}`]}
            >
              <Input
                value={footer[network]}
                maxLength={200}
                inputMode="url"
                placeholder={`https://${SOCIAL_NETWORKS[network].hosts[0]}/…`}
                onChange={(event) => set({ footer: { ...footer, [network]: event.target.value } })}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card as="section" aria-labelledby="cs-sharing-title" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="cs-sharing-title" className="text-fg text-lg font-semibold">
            Search and link previews
          </h2>
          <p className="text-muted text-sm">
            What WhatsApp, Facebook and search engines show for the site.
          </p>
        </div>
        <ImagePickerField
          id={id('sharing.image')}
          label="Link preview picture"
          optional
          hint="Shown when someone shares the site. Without one, the site draws a card with the school name and motto."
          value={sharing.image}
          onChange={(image) => set({ sharing: { ...sharing, image } })}
          error={errors['sharing.image']}
          library={library}
          onLibraryChange={setLibrary}
        />
        <Field
          id={id('sharing.description')}
          label="Description"
          hint={`Optional. ${sharing.description.length} of 200 characters; about 150 shows in search results.`}
          error={errors['sharing.description']}
        >
          <Textarea
            rows={2}
            maxLength={200}
            value={sharing.description}
            onChange={(event) => set({ sharing: { ...sharing, description: event.target.value } })}
          />
        </Field>
      </Card>

      <SaveBar dirty={dirty}>
        <Button type="submit" loading={busy} disabled={!dirty}>
          Save content settings
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!dirty || busy}
          onClick={() => {
            setValue(saved);
            setErrors({});
            reset();
          }}
        >
          <Undo2 aria-hidden size={16} strokeWidth={1.75} /> Undo changes
        </Button>
      </SaveBar>
    </form>
  );
};
