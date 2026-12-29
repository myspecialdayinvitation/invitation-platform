import { ACCEPTED_TYPES, MEDIA_LIMITS, type MediaFamily, type SniffedType } from './constants';

const ascii = (b: Uint8Array, start: number, len: number) =>
  String.fromCharCode(...b.subarray(start, start + len));

/**
 * Detects the real file type from its first bytes ("magic numbers").
 * Never trusts the browser-reported MIME type or the extension alone.
 * Needs at least the first 64 bytes.
 */
export function sniffMime(b: Uint8Array): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a)
    return 'image/png';
  if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return 'image/gif';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    // EBML container: WebM or Matroska. Only accept the WebM doctype.
    return ascii(b, 0, Math.min(b.length, 64)).includes('webm') ? 'video/webm' : null;
  }
  if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') {
    const major = ascii(b, 8, 4);
    const boxSize = (b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!;
    const brands = [major];
    for (let i = 16; i + 4 <= Math.min(boxSize, b.length); i += 4) brands.push(ascii(b, i, 4));
    if (brands.some((x) => x === 'avif' || x === 'avis')) return 'image/avif';
    if (brands.some((x) => ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'].includes(x))) return 'image/heic';
    if (major === 'mif1' || major === 'msf1') return 'image/heic';
    if (major === 'qt  ') return 'video/quicktime';
    if (
      [
        'isom',
        'iso2',
        'iso4',
        'iso5',
        'iso6',
        'mp41',
        'mp42',
        'avc1',
        'dash',
        'M4V ',
        'MSNV',
        'mmp4',
      ].includes(major)
    )
      return 'video/mp4';
    if (major.startsWith('3g')) return 'video/mp4';
    return null;
  }
  return null;
}

export function fileExtension(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim());
  return m ? m[1]!.toLowerCase() : '';
}

export type FileCheck = { ok: true; type: SniffedType; family: MediaFamily } | { ok: false; error: string };

/** Validates a file from its name, size and first bytes. */
export function checkFile(name: string, size: number, head: Uint8Array): FileCheck {
  const ext = fileExtension(name);
  const sniffed = sniffMime(head);
  if (!sniffed) {
    return {
      ok: false,
      error:
        'This file type is not supported. Use JPG, PNG, WebP, GIF or HEIC photos, or MP4, WebM or MOV videos.',
    };
  }
  if (sniffed === 'image/avif') {
    return { ok: false, error: 'AVIF images are not supported yet. Please use JPG, PNG or WebP.' };
  }
  const type = ACCEPTED_TYPES[sniffed];
  if (!type) return { ok: false, error: 'This file type is not supported.' };
  if (!type.extensions.includes(ext)) {
    return {
      ok: false,
      error: `The file name ends in “.${ext || '?'}” but the file is really ${type.extensions[0]!.toUpperCase()}. Rename it or export it again.`,
    };
  }
  const max = type.family === 'image' ? MEDIA_LIMITS.imageMaxBytes : MEDIA_LIMITS.videoMaxBytes;
  if (size > max) {
    const mb = Math.round(max / 1024 / 1024);
    return {
      ok: false,
      error:
        type.family === 'image'
          ? `Photos can be up to ${mb} MB.`
          : `Videos can be up to ${mb} MB (Supabase free plan). Trim or compress it, or use a YouTube/Vimeo link.`,
    };
  }
  if (size === 0) return { ok: false, error: 'This file is empty.' };
  return { ok: true, type, family: type.family };
}

export async function readHead(file: Blob, bytes = 64): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, bytes).arrayBuffer());
}

export async function validateFile(file: File): Promise<FileCheck> {
  return checkFile(file.name, file.size, await readHead(file));
}
