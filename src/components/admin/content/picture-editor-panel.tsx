'use client';

import { FlipHorizontal2, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { ChoiceCards, RangeField } from '@/components/admin/controls';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';
import {
  cropFor,
  NO_EDITS,
  PICTURE_SHAPES,
  turnedSize,
  type PictureEdits,
  type PictureShape,
} from '@/lib/picture-edit';
import { cn } from '@/lib/utils';

import type { EditablePicture, SavedPicture } from './picture-types';

type Draft = {
  rotate: PictureEdits['rotate'];
  flip: boolean;
  shape: PictureShape;
  zoom: number;
  cx: number;
  cy: number;
  brightness: number;
  contrast: number;
  saturation: number;
  focusX: number;
  focusY: number;
};

const START: Draft = {
  rotate: 0,
  flip: false,
  shape: 'free',
  zoom: 1,
  cx: 0.5,
  cy: 0.5,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  focusX: 50,
  focusY: 50,
};

/** Rebuilds the sliders from a saved edit. */
const draftFrom = (saved: EditablePicture, size: { width: number; height: number }): Draft => {
  const edits = { ...NO_EDITS, ...(saved.edits ?? {}) } as PictureEdits;
  const turned = turnedSize(size.width, size.height, edits.rotate);
  const { crop } = edits;
  const cropRatio = (crop.width * turned.width) / (crop.height * turned.height);
  const shape =
    (Object.keys(PICTURE_SHAPES) as PictureShape[]).find((key) => {
      const ratio = PICTURE_SHAPES[key].ratio;
      return ratio !== null && Math.abs(ratio - cropRatio) < 0.02;
    }) ?? 'free';
  const full = cropFor(turned, shape, 1, 0.5, 0.5);
  return {
    rotate: edits.rotate,
    flip: edits.flip,
    shape,
    zoom: Math.min(4, Math.max(1, full.width / crop.width)),
    cx: crop.x + crop.width / 2,
    cy: crop.y + crop.height / 2,
    brightness: edits.brightness,
    contrast: edits.contrast,
    saturation: edits.saturation,
    focusX: saved.focusX,
    focusY: saved.focusY,
  };
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The picture editor itself. Loaded by picture-editor.tsx when its dialog opens. */
export const PictureEditorPanel = ({
  picture,
  onSaved,
  onClose,
}: {
  picture: EditablePicture;
  onSaved: (saved: SavedPicture) => void;
  onClose: () => void;
}) => {
  const id = useId();
  const stage = useRef<HTMLCanvasElement>(null);
  const results = useRef<(HTMLCanvasElement | null)[]>([]);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(
    null,
  );
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Draft>(START);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => {
    setError(null);
    setDraft((current) => ({ ...current, ...patch }));
  };

  useEffect(() => {
    let stale = false;
    const element = new Image();
    element.onload = () => {
      if (stale) return;
      setImage(element);
      setDraft(draftFrom(picture, { width: element.naturalWidth, height: element.naturalHeight }));
    };
    element.onerror = () => {
      if (!stale) setFailed(true);
    };
    element.src = picture.originalSrc;
    return () => {
      stale = true;
    };
  }, [picture]);

  const size = image
    ? turnedSize(image.naturalWidth, image.naturalHeight, draft.rotate)
    : { width: 4, height: 3 };
  const crop = cropFor(size, draft.shape, draft.zoom, draft.cx, draft.cy);
  const filter = `brightness(${draft.brightness}%) saturate(${draft.saturation}%) contrast(${draft.contrast}%)`;

  useEffect(() => {
    const canvas = stage.current;
    if (!image || !canvas) return;
    const scale = Math.min(1, 900 / Math.max(size.width, size.height));
    canvas.width = Math.round(size.width * scale);
    canvas.height = Math.round(size.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.translate(canvas.width / 2, canvas.height / 2);
    // Same order as the server: turned first, then mirrored.
    context.scale(draft.flip ? -1 : 1, 1);
    context.rotate((draft.rotate * Math.PI) / 180);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, -width / 2, -height / 2, width, height);
  }, [image, size.width, size.height, draft.flip, draft.rotate]);

  useEffect(() => {
    const source = stage.current;
    if (!image || !source) return;
    for (const canvas of results.current) {
      if (!canvas) continue;
      const width = Math.max(1, Math.round(crop.width * source.width));
      const height = Math.max(1, Math.round(crop.height * source.height));
      canvas.width = width;
      canvas.height = height;
      canvas
        .getContext('2d')
        ?.drawImage(
          source,
          crop.x * source.width,
          crop.y * source.height,
          width,
          height,
          0,
          0,
          width,
          height,
        );
    }
  }, [image, crop.x, crop.y, crop.width, crop.height, draft.flip, draft.rotate]);

  const turn = (by: 90 | 270) =>
    set({
      rotate: ((draft.rotate + by) % 360) as Draft['rotate'],
      cx: 0.5,
      cy: 0.5,
      focusX: 50,
      focusY: 50,
    });

  const move = (event: React.PointerEvent) => {
    const from = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!from || !box) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) from.moved = true;
    if (!from.moved) return;
    set({
      cx: clamp(from.cx + dx / box.width, crop.width / 2, 1 - crop.width / 2),
      cy: clamp(from.cy + dy / box.height, crop.height / 2, 1 - crop.height / 2),
    });
  };

  const drop = (event: React.PointerEvent) => {
    const from = drag.current;
    const box = frame.current?.getBoundingClientRect();
    drag.current = null;
    if (!from || from.moved || !box) return;
    // A click, not a drag: that spot is what must stay in view.
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    set({
      focusX: Math.round(clamp((x - crop.x) / crop.width, 0, 1) * 100),
      focusY: Math.round(clamp((y - crop.y) / crop.height, 0, 1) * 100),
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const { rotate, flip, brightness, contrast, saturation, focusX, focusY } = draft;
    try {
      const edits: PictureEdits = { rotate, flip, crop, brightness, contrast, saturation };
      const result = await api.put<Omit<SavedPicture, 'edits'>>(
        `/api/admin/media/${picture.id}/edit`,
        { edits, focusX, focusY },
      );
      toast.success('Picture saved', { description: 'Every page that shows it has the new one.' });
      onSaved({ ...result, edits });
      onClose();
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? (Object.values(problem.byField)[0] ?? problem.message)
          : toErrorMessage(problem),
      );
    } finally {
      setSaving(false);
    }
  };

  if (failed) {
    return (
      <InlineAlert tone="danger" title="The picture could not be opened">
        Close this and try again. If it keeps happening, upload the picture again.
      </InlineAlert>
    );
  }

  const roomX = 1 - crop.width;
  const roomY = 1 - crop.height;
  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="bg-surface-strong grid place-items-center rounded-md p-3">
            <div
              ref={frame}
              className="relative max-w-full touch-none overflow-hidden select-none"
              style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: '44dvh' }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = {
                  x: event.clientX,
                  y: event.clientY,
                  cx: crop.x + crop.width / 2,
                  cy: crop.y + crop.height / 2,
                  moved: false,
                };
              }}
              onPointerMove={move}
              onPointerUp={drop}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              <canvas
                ref={stage}
                role="img"
                aria-label={`Being edited: ${picture.alt}`}
                className="block size-full max-h-[44dvh]"
                style={{ filter }}
              />
              {/* What is cut away is dimmed by the box's enormous shadow. */}
              <div
                aria-hidden
                className="picture-crop border-paper absolute border-2"
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.width * 100}%`,
                  height: `${crop.height * 100}%`,
                }}
              >
                <span
                  className="border-ink bg-sun absolute size-5 -translate-1/2 rounded-full border-2"
                  style={{ left: `${draft.focusX}%`, top: `${draft.focusY}%` }}
                />
              </div>
            </div>
          </div>
          <p className="text-muted text-sm">
            Drag the picture to choose the part to keep. Click it to place the yellow dot on what
            must stay in view, such as a face. The sliders do the same.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => turn(270)}>
              <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Turn left
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => turn(90)}>
              <RotateCw aria-hidden size={16} strokeWidth={1.75} /> Turn right
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-pressed={draft.flip}
              onClick={() =>
                set({ flip: !draft.flip, cx: 1 - draft.cx, focusX: 100 - draft.focusX })
              }
            >
              <FlipHorizontal2 aria-hidden size={16} strokeWidth={1.75} /> Mirror
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(START)}>
              <Undo2 aria-hidden size={16} strokeWidth={1.75} /> Back to the original
            </Button>
          </div>
          <div>
            <p className="text-fg mb-2 text-sm font-medium">How pages will show it</p>
            <div className="flex flex-wrap items-start gap-3">
              {[
                { label: 'Wide', shape: 'aspect-[16/9] w-44' },
                { label: 'Square', shape: 'aspect-square w-24' },
                { label: 'Tall', shape: 'aspect-[3/4] w-20' },
              ].map((item, index) => (
                <figure key={item.label} className="m-0 flex flex-col gap-1">
                  <canvas
                    ref={(element) => {
                      results.current[index] = element;
                    }}
                    aria-hidden
                    className={cn('bg-surface-strong rounded-md object-cover', item.shape)}
                    style={{ filter, objectPosition: `${draft.focusX}% ${draft.focusY}%` }}
                  />
                  <figcaption className="text-subtle text-xs">{item.label}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <ChoiceCards
            legend="Shape"
            name={`${id}-shape`}
            value={draft.shape}
            columns="grid-cols-2"
            options={(Object.keys(PICTURE_SHAPES) as PictureShape[]).map((key) => ({
              value: key,
              label: PICTURE_SHAPES[key].label,
            }))}
            onChange={(shape) => set({ shape })}
          />
          <RangeField
            id={`${id}-zoom`}
            label="Zoom"
            value={draft.zoom}
            min={1}
            max={4}
            step={0.05}
            valueText={`${Math.round(draft.zoom * 100)}%`}
            onChange={(zoom) => set({ zoom })}
          />
          <RangeField
            id={`${id}-x`}
            label="Part to keep: left to right"
            value={roomX > 0.001 ? Math.round((crop.x / roomX) * 100) : 50}
            min={0}
            max={100}
            valueText={roomX > 0.001 ? `${Math.round((crop.x / roomX) * 100)}%` : 'All of it'}
            disabled={roomX <= 0.001}
            onChange={(value) => set({ cx: (value / 100) * roomX + crop.width / 2 })}
          />
          <RangeField
            id={`${id}-y`}
            label="Part to keep: top to bottom"
            value={roomY > 0.001 ? Math.round((crop.y / roomY) * 100) : 50}
            min={0}
            max={100}
            valueText={roomY > 0.001 ? `${Math.round((crop.y / roomY) * 100)}%` : 'All of it'}
            disabled={roomY <= 0.001}
            onChange={(value) => set({ cy: (value / 100) * roomY + crop.height / 2 })}
          />
          <div className="border-line grid gap-x-4 border-t pt-4 sm:grid-cols-2">
            {(
              [
                ['focusX', 'Keep in view: left to right', 0, 100],
                ['focusY', 'Keep in view: top to bottom', 0, 100],
                ['brightness', 'Brightness', 50, 150],
                ['contrast', 'Contrast', 50, 150],
                ['saturation', 'Colour', 0, 200],
              ] as const
            ).map(([key, label, min, max]) => (
              <RangeField
                key={key}
                id={`${id}-${key}`}
                label={label}
                value={draft[key]}
                min={min}
                max={max}
                valueText={`${draft[key]}%`}
                onChange={(value) => set({ [key]: value })}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={save} loading={saving} disabled={!image}>
          Save picture
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
};
