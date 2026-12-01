'use client';

import { ImageOff, ImagePlus, Images } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { PicturePicker, withEdited } from '@/components/admin/content/image-picker';
import type { LibraryImage } from '@/components/admin/content/picture-types';
import { thumbnailUrl as thumbnail } from '@/components/admin/content/thumbnail';
import { EditPictureButton } from '@/components/admin/content/picture-editor';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';
import type { PictureSlot } from '@/lib/content/picture-slots';

export type BoardPage = { key: string; title: string; path: string; slots: PictureSlot[] };

/**
 * Every picture on the public pages in one place. Changing one saves straight
 * away, with Undo in the message that confirms it.
 */
export const PictureBoard = ({
  pages: initialPages,
  library: initialLibrary,
}: {
  pages: BoardPage[];
  library: LibraryImage[];
}) => {
  const router = useRouter();
  const [pages, setPages] = useState(initialPages);
  const [library, setLibrary] = useState(initialLibrary);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const byRef = useMemo(() => new Map(library.map((image) => [image.ref, image])), [library]);

  const put = async (page: BoardPage, slot: PictureSlot, ref: string, undo: boolean) => {
    const key = `${page.key}:${slot.path}`;
    const previous = slot.ref;
    setSaving(key);
    const show = (next: string) =>
      setPages((current) =>
        current.map((other) =>
          other.key === page.key
            ? {
                ...other,
                slots: other.slots.map((item) =>
                  item.path === slot.path ? { ...item, ref: next } : item,
                ),
              }
            : other,
        ),
      );
    show(ref);
    try {
      await api.put(`/api/admin/content/${page.key}/picture`, { path: slot.path, ref });
      toast.success(undo ? 'Picture put back' : ref ? 'Picture changed' : 'Picture removed', {
        description: `${page.title}: ${slot.label}`,
        ...(undo
          ? {}
          : {
              action: {
                label: 'Undo',
                onClick: () => void put(page, { ...slot, ref }, previous, true),
              },
            }),
      });
      router.refresh();
    } catch (error) {
      show(previous);
      toast.error('Not saved. The picture is unchanged.', {
        description:
          error instanceof ApiError
            ? (Object.values(error.byField)[0] ?? error.message)
            : toErrorMessage(error),
      });
    } finally {
      setSaving(null);
    }
  };

  const needle = query.trim().toLowerCase();
  const shown = pages
    .map((page) => ({
      ...page,
      slots: page.slots.filter((slot) =>
        `${page.title} ${slot.section} ${slot.label} ${byRef.get(slot.ref)?.alt ?? ''}`
          .toLowerCase()
          .includes(needle),
      ),
    }))
    .filter((page) => page.slots.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-md">
        <Field id="picture-search" label="Find a picture" hint="By page, caption or what it shows.">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} />
        </Field>
      </div>
      <nav aria-label="Pages on this board" className="flex flex-wrap gap-2">
        {shown.map((page) => (
          <a
            key={page.key}
            href={`#pictures-${page.key}`}
            className={buttonClasses('secondary', 'sm')}
          >
            {page.title}
            <span className="text-subtle font-normal tabular-nums">{page.slots.length}</span>
          </a>
        ))}
      </nav>
      {shown.length === 0 ? (
        <Card>
          <EmptyState icon={Images} title="No pictures match">
            Try a page name, such as Academics, or a word from the caption.
          </EmptyState>
        </Card>
      ) : null}
      {shown.map((page) => (
        <section
          key={page.key}
          aria-labelledby={`pictures-${page.key}`}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={`pictures-${page.key}`} className="text-title text-fg scroll-mt-28">
              {page.title}
            </h2>
            <a
              href={page.path}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-text inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              View the page
            </a>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {page.slots.map((slot) => {
              const image = byRef.get(slot.ref);
              const busy = saving === `${page.key}:${slot.path}`;
              return (
                <li key={slot.path}>
                  <Card className="flex h-full flex-col gap-3 p-3">
                    <div className="bg-surface-strong aspect-[16/10] overflow-hidden rounded-md">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL
                        <img
                          src={thumbnail(image.src, 640)}
                          alt={image.alt}
                          loading="lazy"
                          className="size-full object-cover"
                          style={{ objectPosition: image.focus }}
                        />
                      ) : (
                        <span className="text-subtle grid size-full place-items-center text-center text-sm">
                          <span className="flex flex-col items-center gap-2">
                            <ImageOff aria-hidden size={24} strokeWidth={1.75} />
                            {slot.ref ? 'Missing: choose another' : 'No picture here'}
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                      <h3 className="text-fg font-semibold">{slot.label}</h3>
                      <p className="text-subtle text-sm">{slot.section}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <PicturePicker
                        label={slot.label}
                        value={slot.ref}
                        library={library}
                        onLibraryChange={setLibrary}
                        onChoose={(chosen) => {
                          if (chosen.ref !== slot.ref) void put(page, slot, chosen.ref, false);
                        }}
                        trigger={
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            loading={busy}
                            aria-label={`${image ? 'Change' : 'Choose'} picture: ${page.title}, ${slot.label}`}
                          >
                            <ImagePlus aria-hidden size={16} strokeWidth={1.75} />
                            {image ? 'Change picture' : 'Choose picture'}
                          </Button>
                        }
                      />
                      {image?.editable ? (
                        <EditPictureButton
                          picture={image.editable}
                          onSaved={(saved) => {
                            setLibrary((current) => withEdited(current, slot.ref, saved));
                            router.refresh();
                          }}
                        />
                      ) : null}
                      {slot.optional && slot.ref ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void put(page, slot, '', false)}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
};
