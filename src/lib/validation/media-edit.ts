import { z } from 'zod';

const fraction = z.number().min(0).max(1);
const percent = (min: number, max: number) => z.number().int().min(min).max(max);

/** An edit to a library picture, shared by the picture editor and the server. */
export const pictureEditSchema = z.object({
  edits: z.object({
    rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    flip: z.boolean(),
    crop: z
      .object({
        x: fraction,
        y: fraction,
        width: z.number().min(0.02).max(1),
        height: z.number().min(0.02).max(1),
      })
      .refine(
        (crop) => crop.x + crop.width <= 1.001 && crop.y + crop.height <= 1.001,
        'The part to keep must be inside the picture.',
      ),
    brightness: percent(50, 150),
    contrast: percent(50, 150),
    saturation: percent(0, 200),
  }),
  focusX: percent(0, 100),
  focusY: percent(0, 100),
});

/** Swapping one picture on a page, from the Site pictures board. */
export const pagePictureSchema = z.object({
  /** Where it is, e.g. "hero.slides.2.image". */
  path: z
    .string()
    .max(120)
    .regex(/^[a-zA-Z0-9]+(?:\.[a-zA-Z0-9]+)+$/, 'That picture is no longer on the page.'),
  ref: z.string().trim().max(120),
});
