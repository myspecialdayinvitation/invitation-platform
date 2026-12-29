import { z } from 'zod';
import type { CSSProperties } from 'react';

/**
 * Metadata stored next to an image/video URL in section content
 * (`<key>Meta`). The URL stays the source of truth for rendering (so pasted
 * external links keep working); `mediaId` links it to the library so
 * media_usages (where used / delete protection) stay accurate, and
 * crop/focal are applied non-destructively at render time.
 */
const pct = z.number().min(0).max(100);

export const cropAreaSchema = z.object({
  x: pct,
  y: pct,
  width: z.number().gt(0).max(100),
  height: z.number().gt(0).max(100),
});
export type CropArea = z.infer<typeof cropAreaSchema>;

export const mediaMetaSchema = z.object({
  mediaId: z.string().uuid().optional(),
  role: z.string().max(20).optional(),
  /** crop area in % of the image */
  crop: cropAreaSchema.optional(),
  /** focal point in % (crop centre) */
  focal: z.object({ x: pct, y: pct }).optional(),
  /** aspect preset key, see ASPECT_PRESETS */
  aspect: z.string().max(20).optional(),
  /** natural size of the stored file */
  w: z.number().int().positive().optional(),
  h: z.number().int().positive().optional(),
  /** small variant for grids */
  thumb: z.string().max(2000).optional(),
  /** video poster */
  poster: z.string().max(2000).optional(),
  mime: z.string().max(60).optional(),
  alt: z.string().max(300).optional(),
});
export type MediaMeta = z.infer<typeof mediaMetaSchema>;

/** Lenient reader for rendering (invalid meta -> undefined). */
export function readMeta(v: unknown): MediaMeta | undefined {
  const r = mediaMetaSchema.safeParse(v);
  return r.success ? r.data : undefined;
}

export const metaKey = (key: string) => `${key}Meta`;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * CSS for an object-fit: cover <img> that shows exactly the crop area when
 * the container has the crop's aspect ratio (and the closest sensible view
 * otherwise). Pure, so it is unit-tested.
 */
export function cropToStyle(meta: MediaMeta | undefined): CSSProperties {
  if (!meta) return {};
  const { crop, focal, w, h } = meta;
  if (crop && w && h) {
    const imageAspect = w / h;
    const cropAspect = (crop.width * w) / (crop.height * h);
    // visible region (in % of the image) of a cover-fit at the crop aspect
    const vw = cropAspect < imageAspect ? (cropAspect / imageAspect) * 100 : 100;
    const vh = cropAspect < imageAspect ? 100 : (imageAspect / cropAspect) * 100;
    const cx = crop.x + crop.width / 2;
    const cy = crop.y + crop.height / 2;
    const vx = clamp(cx - vw / 2, 0, 100 - vw);
    const vy = clamp(cy - vh / 2, 0, 100 - vh);
    const posX = vw >= 100 ? 50 : (vx / (100 - vw)) * 100;
    const posY = vh >= 100 ? 50 : (vy / (100 - vh)) * 100;
    const scale = Math.max(1, Math.min(vw / crop.width, vh / crop.height));
    const originX = ((cx - vx) / vw) * 100;
    const originY = ((cy - vy) / vh) * 100;
    const r = (n: number) => Math.round(n * 100) / 100;
    const style: CSSProperties = { objectPosition: `${r(posX)}% ${r(posY)}%` };
    if (scale > 1.001) {
      style.transform = `scale(${r(scale)})`;
      style.transformOrigin = `${r(originX)}% ${r(originY)}%`;
    }
    return style;
  }
  if (focal) return { objectPosition: `${focal.x}% ${focal.y}%` };
  if (crop) return { objectPosition: `${crop.x + crop.width / 2}% ${crop.y + crop.height / 2}%` };
  return {};
}

/** Aspect ratio (w/h) of the crop in pixels, if known. */
export function cropAspect(meta: MediaMeta | undefined): number | null {
  if (!meta?.crop || !meta.w || !meta.h) return null;
  return (meta.crop.width * meta.w) / (meta.crop.height * meta.h);
}

const VIDEO_EXT = /\.(mp4|m4v|webm|mov)(\?|#|$)/i;

/** True for uploaded / direct video files (not YouTube/Vimeo pages). */
export function isDirectVideo(url: string, meta?: MediaMeta): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (meta?.mime?.startsWith('video/')) return true;
  return VIDEO_EXT.test(url);
}
