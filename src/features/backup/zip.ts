import { Zip, ZipDeflate, ZipPassThrough, strFromU8, strToU8, unzipSync } from 'fflate';
import { ZIP_BACKUP_ENTRY, mediaFromZipEntry } from './format';

/**
 * Streaming ZIP writer (fflate). Files are added one at a time and their
 * compressed chunks collected, so a caller can download a media file, add
 * it and drop its bytes before fetching the next one. Media is stored
 * without re-compression (WebP/MP4 are already compressed).
 */
export class ZipBuilder {
  private readonly chunks: Uint8Array[] = [];
  private readonly zip: Zip;
  private readonly done: Promise<void>;
  private bytes = 0;

  constructor() {
    let resolve!: () => void;
    let reject!: (e: Error) => void;
    this.done = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.zip = new Zip((err, chunk, final) => {
      if (err) {
        reject(err);
        return;
      }
      this.chunks.push(chunk);
      this.bytes += chunk.length;
      if (final) resolve();
    });
  }

  /** Bytes written so far. */
  get size(): number {
    return this.bytes;
  }

  addFile(name: string, data: Uint8Array, compress = false): void {
    const file = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    this.zip.add(file);
    file.push(data, true);
  }

  addText(name: string, text: string): void {
    this.addFile(name, strToU8(text), true);
  }

  /** Finishes the archive and returns its chunks (wrap in a Blob to download). */
  async finish(): Promise<Uint8Array[]> {
    this.zip.end();
    await this.done;
    return this.chunks;
  }
}

export interface ZipMediaEntry {
  bucket: string;
  key: string;
  data: Uint8Array;
}

export interface ReadZipResult {
  backupText: string | null;
  media: ZipMediaEntry[];
  /** entries that were neither backup.json nor a safe media path */
  ignored: string[];
}

/** Reads a backup ZIP made by this page: backup.json + media/<storage key>. */
export function readBackupZip(bytes: Uint8Array): ReadZipResult {
  const files = unzipSync(bytes);
  let backupText: string | null = null;
  const media: ZipMediaEntry[] = [];
  const ignored: string[] = [];
  for (const [name, data] of Object.entries(files)) {
    if (name === ZIP_BACKUP_ENTRY) {
      backupText = strFromU8(data);
      continue;
    }
    if (name.endsWith('/')) continue; // directory entry
    const target = mediaFromZipEntry(name);
    if (target) media.push({ ...target, data });
    else ignored.push(name);
  }
  return { backupText, media, ignored };
}

/** ZIP files start with "PK\x03\x04" (or PK\x05\x06 when empty). */
export function looksLikeZip(head: Uint8Array): boolean {
  return head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && (head[2] === 0x03 || head[2] === 0x05);
}
