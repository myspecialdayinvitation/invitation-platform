import { describe, expect, it } from 'vitest';
import { checkFile, fileExtension, sniffMime } from './validation';
import { fitWithin, optimisedName } from './processing';
import { cropAspect, cropToStyle, isDirectVideo, readMeta } from './meta';
import { filterMedia, formatDuration, DEFAULT_FILTERS } from './filters';
import { MEDIA_LIMITS } from './constants';
import { buildContentSchema } from '@/features/sections/fields';
import type { MediaItem } from '@/lib/api/media';

const bytes = (...parts: (number[] | string)[]) => {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === 'string') for (const c of p) out.push(c.charCodeAt(0));
    else out.push(...p);
  }
  while (out.length < 64) out.push(0);
  return new Uint8Array(out);
};
const ftyp = (major: string, ...compat: string[]) =>
  bytes([0, 0, 0, 16 + compat.length * 4], 'ftyp', major, [0, 0, 0, 0], ...compat);

describe('sniffMime (magic bytes)', () => {
  it('detects images', () => {
    expect(sniffMime(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMime(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffMime(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffMime(bytes('RIFF', [1, 2, 3, 4], 'WEBP'))).toBe('image/webp');
    expect(sniffMime(ftyp('heic', 'mif1', 'heic'))).toBe('image/heic');
    expect(sniffMime(ftyp('mif1', 'avif'))).toBe('image/avif');
  });
  it('detects videos', () => {
    expect(sniffMime(ftyp('isom', 'iso2', 'mp41'))).toBe('video/mp4');
    expect(sniffMime(ftyp('qt  '))).toBe('video/quicktime');
    expect(sniffMime(bytes([0x1a, 0x45, 0xdf, 0xa3], 'xxxxwebm'))).toBe('video/webm');
    expect(sniffMime(bytes([0x1a, 0x45, 0xdf, 0xa3], 'matroska'))).toBeNull();
  });
  it('rejects unknown / disguised content', () => {
    expect(sniffMime(bytes('<html><script>'))).toBeNull();
    expect(sniffMime(bytes('%PDF-1.7'))).toBeNull();
    expect(sniffMime(new Uint8Array([0xff]))).toBeNull();
  });
});

describe('checkFile', () => {
  const jpg = bytes([0xff, 0xd8, 0xff]);
  it('accepts a matching type within limits', () => {
    const r = checkFile('IMG_1.JPG', 1000, jpg);
    expect(r.ok && r.family).toBe('image');
  });
  it('rejects an extension that does not match the real type', () => {
    const r = checkFile('photo.png', 1000, jpg);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/really JPG/);
  });
  it('rejects scripts renamed to .jpg', () => {
    expect(checkFile('evil.jpg', 100, bytes('<svg onload=alert(1)>')).ok).toBe(false);
  });
  it('enforces size limits per family', () => {
    expect(checkFile('a.jpg', MEDIA_LIMITS.imageMaxBytes + 1, jpg).ok).toBe(false);
    expect(checkFile('a.mp4', MEDIA_LIMITS.videoMaxBytes, ftyp('isom')).ok).toBe(true);
    expect(checkFile('a.mp4', MEDIA_LIMITS.videoMaxBytes + 1, ftyp('isom')).ok).toBe(false);
    expect(checkFile('a.jpg', 0, jpg).ok).toBe(false);
  });
  it('rejects AVIF with a clear message', () => {
    const r = checkFile('a.avif', 10, ftyp('avif'));
    expect(r.ok).toBe(false);
  });
  it('reads extensions', () => {
    expect(fileExtension('a.b.JPeG')).toBe('jpeg');
    expect(fileExtension('noext')).toBe('');
  });
});

describe('image sizing', () => {
  it('fits the longest edge and never upscales', () => {
    expect(fitWithin(4000, 3000, 2400)).toEqual({ width: 2400, height: 1800 });
    expect(fitWithin(3000, 4000, 800)).toEqual({ width: 600, height: 800 });
    expect(fitWithin(500, 300, 2400)).toEqual({ width: 500, height: 300 });
    expect(fitWithin(0, 10, 100)).toEqual({ width: 0, height: 0 });
  });
  it('renames optimised files', () => {
    expect(optimisedName('IMG_1234.HEIC', 'image/webp')).toBe('IMG_1234.webp');
    expect(optimisedName('x.png', 'image/jpeg')).toBe('x.jpg');
  });
});

describe('crop rendering', () => {
  it('shows exactly the crop area at its aspect', () => {
    // 2000x1000 image, crop the right half square (x 50%, width 50%, full height)
    const s = cropToStyle({ crop: { x: 50, y: 0, width: 50, height: 100 }, w: 2000, h: 1000 });
    expect(s.objectPosition).toBe('100% 50%');
    expect(s.transform).toBeUndefined();
  });
  it('zooms into a smaller crop', () => {
    const s = cropToStyle({ crop: { x: 25, y: 25, width: 50, height: 50 }, w: 1000, h: 1000 });
    expect(s.objectPosition).toBe('50% 50%');
    expect(s.transform).toBe('scale(2)');
    expect(s.transformOrigin).toBe('50% 50%');
  });
  it('falls back to the focal point without dimensions', () => {
    expect(cropToStyle({ focal: { x: 20, y: 70 } })).toEqual({ objectPosition: '20% 70%' });
    expect(cropToStyle(undefined)).toEqual({});
  });
  it('computes crop aspect', () => {
    expect(cropAspect({ crop: { x: 0, y: 0, width: 50, height: 100 }, w: 2000, h: 1000 })).toBe(1);
    expect(cropAspect({})).toBeNull();
  });
  it('reads meta leniently', () => {
    expect(readMeta({ mediaId: 'not-a-uuid' })).toBeUndefined();
    expect(readMeta({ role: 'hero' })).toEqual({ role: 'hero' });
  });
  it('detects direct video files', () => {
    expect(isDirectVideo('https://x.supabase.co/storage/v1/object/public/media/a/main.mp4')).toBe(true);
    expect(isDirectVideo('https://youtube.com/watch?v=abc')).toBe(false);
    expect(isDirectVideo('https://cdn.test/v', { mime: 'video/webm' })).toBe(true);
    expect(isDirectVideo('javascript:alert(1)//.mp4')).toBe(false);
  });
});

describe('section schema with media meta', () => {
  it('keeps <key>Meta for image fields and drops invalid meta', () => {
    const schema = buildContentSchema([{ kind: 'image', key: 'photo', label: 'Photo', role: 'profile' }]);
    const ok = schema.parse({
      photo: 'https://a.test/x.webp',
      photoMeta: { mediaId: '70000000-0000-4000-8000-000000000001', role: 'profile' },
    });
    expect(ok.photoMeta).toEqual({ mediaId: '70000000-0000-4000-8000-000000000001', role: 'profile' });
    const bad = schema.parse({ photo: 'https://a.test/x.webp', photoMeta: { crop: 'nope' } });
    expect(bad.photoMeta).toBeUndefined();
    expect(bad.photo).toBe('https://a.test/x.webp');
  });
});

describe('library filters', () => {
  const item = (p: Partial<MediaItem>): MediaItem =>
    ({
      id: crypto.randomUUID(),
      kind: 'image',
      storage_key: 'k',
      embed_url: null,
      mime_type: 'image/webp',
      size_bytes: 1,
      width: 1,
      height: 1,
      duration_seconds: null,
      variants: {},
      caption: null,
      alt_text: null,
      original_name: 'x.jpg',
      created_at: '',
      updated_at: '',
      url: '',
      previewUrl: null,
      usedBy: [],
      ...p,
    }) as MediaItem;
  const items = [
    item({ original_name: 'beach.jpg', usedBy: [{ invitation_id: 'i1', title: 'A', deleted: false }] }),
    item({ kind: 'video', original_name: 'clip.mp4' }),
    item({ kind: 'embed', original_name: 'YouTube' }),
    item({ original_name: 'old.jpg', usedBy: [{ invitation_id: 'i2', title: 'B', deleted: true }] }),
  ];
  it('filters by type, invitation, unused and search', () => {
    expect(filterMedia(items, { ...DEFAULT_FILTERS, type: 'video' })).toHaveLength(2);
    expect(filterMedia(items, { ...DEFAULT_FILTERS, type: 'image' })).toHaveLength(2);
    expect(filterMedia(items, { ...DEFAULT_FILTERS, invitationId: 'i1' })).toHaveLength(1);
    // usage in a trashed invitation counts as unused
    expect(filterMedia(items, { ...DEFAULT_FILTERS, unusedOnly: true })).toHaveLength(3);
    expect(filterMedia(items, { ...DEFAULT_FILTERS, search: 'BEACH' })).toHaveLength(1);
  });
  it('formats durations', () => {
    expect(formatDuration(75.4)).toBe('1:15');
    expect(formatDuration(null)).toBe('');
  });
});
