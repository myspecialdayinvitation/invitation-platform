import { MEDIA_LIMITS } from './constants';

/** Scale (w, h) down so the longest edge is at most `max` (never upscales). */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const longest = Math.max(width, height);
  if (longest <= max) return { width: Math.round(width), height: Math.round(height) };
  const s = max / longest;
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/** Output name for an optimised file: "IMG_1234.HEIC" -> "IMG_1234.webp". */
export function optimisedName(name: string, mime: string): string {
  const base = name.replace(/\.[^.]+$/, '') || 'photo';
  const ext = mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1] || 'bin';
  return `${base}.${ext}`;
}

export interface ProcessedImage {
  main: Blob;
  thumb: Blob;
  width: number;
  height: number;
  /** true when the main file is the untouched original (animated GIF) */
  keptOriginal: boolean;
}

interface Drawable {
  width: number;
  height: number;
  source: CanvasImageSource;
  close?: () => void;
}

/**
 * Decode with EXIF orientation applied. createImageBitmap honours
 * `imageOrientation: 'from-image'`; the <img> fallback relies on the
 * browser default (`image-orientation: from-image`, all modern browsers).
 */
async function decode(file: Blob): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close() };
    } catch {
      /* fall through to <img> (e.g. HEIC on Safari) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, source: img };
  } finally {
    // revoke after draw: the decoded image stays usable
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Re-encode to WebP (JPEG fallback when the browser cannot encode WebP).
 * Re-encoding through a canvas drops ALL metadata - EXIF, GPS location,
 * camera serials - which is what we want for guest-facing photos.
 */
async function encode(
  d: Drawable,
  maxEdge: number,
  quality: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = fitWithin(d.width, d.height, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot process images. Please try another browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(d.source, 0, 0, width, height);
  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  if (!blob) throw new Error('Could not optimise this image.');
  return { blob, width, height };
}

export async function processImage(file: File, mime: string): Promise<ProcessedImage> {
  let d: Drawable;
  try {
    d = await decode(file);
  } catch {
    throw new Error(
      mime === 'image/heic'
        ? 'This browser cannot open HEIC photos. On iPhone, choose “Most Compatible” in Camera settings or export as JPEG, then upload again.'
        : 'This image could not be opened. It may be damaged.',
    );
  }
  try {
    if (!d.width || !d.height) throw new Error('This image has no size.');
    const thumb = await encode(d, MEDIA_LIMITS.thumbLongEdge, MEDIA_LIMITS.thumbQuality);
    if (mime === 'image/gif') {
      // Keep animated GIFs as they are (re-encoding would drop the animation).
      // GIF carries no EXIF/GPS block.
      return { main: file, thumb: thumb.blob, width: d.width, height: d.height, keptOriginal: true };
    }
    const main = await encode(d, MEDIA_LIMITS.imageLongEdge, MEDIA_LIMITS.imageQuality);
    return {
      main: main.blob,
      thumb: thumb.blob,
      width: main.width,
      height: main.height,
      keptOriginal: false,
    };
  } finally {
    d.close?.();
  }
}

export interface VideoInfo {
  width: number | null;
  height: number | null;
  duration: number | null;
  poster: Blob | null;
}

/**
 * Reads size/duration and grabs a poster frame near the start where the
 * browser can decode the video (MOV/HEVC often cannot outside Safari - the
 * upload still works, just without a poster).
 */
export function readVideo(file: File, timeoutMs = 10_000): Promise<VideoInfo> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    let done = false;
    const finish = (info: VideoInfo) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      v.removeAttribute('src');
      v.load();
      resolve(info);
    };
    const meta = (): VideoInfo => ({
      width: v.videoWidth || null,
      height: v.videoHeight || null,
      duration: Number.isFinite(v.duration) ? Math.round(v.duration * 100) / 100 : null,
      poster: null,
    });
    const timer = setTimeout(() => finish(meta()), timeoutMs);
    v.muted = true;
    v.playsInline = true;
    v.preload = 'metadata';
    v.onerror = () => finish({ width: null, height: null, duration: null, poster: null });
    v.onloadedmetadata = () => {
      const t = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(0.5, v.duration / 2) : 0;
      v.currentTime = t;
    };
    v.onseeked = async () => {
      const info = meta();
      try {
        if (info.width && info.height) {
          const { width, height } = fitWithin(info.width, info.height, MEDIA_LIMITS.thumbLongEdge);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(v, 0, 0, width, height);
          let blob = await canvasToBlob(canvas, 'image/webp', MEDIA_LIMITS.thumbQuality);
          if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
          info.poster = blob;
        }
      } catch {
        /* poster is optional */
      }
      finish(info);
    };
    v.src = url;
  });
}
