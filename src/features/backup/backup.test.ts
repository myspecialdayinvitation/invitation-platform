import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  BACKUP_FORMAT,
  RESTORE_TABLES,
  backupFileName,
  buildBackup,
  estimateMediaBytes,
  listBackupInvitations,
  mediaFromZipEntry,
  mediaObjects,
  orderTables,
  parseBackup,
  parseBackupText,
  previewRows,
  zipEntryName,
  type RestoreResult,
} from './format';
import { ZipBuilder, looksLikeZip, readBackupZip } from './zip';

function sample() {
  return buildBackup({
    tables: {
      guests: [
        { id: 'g1', invitation_id: 'i1', name: 'Lola', code: 'ABCD2345' },
        { id: 'g2', invitation_id: 'i1', name: 'Tito', code: 'ABCD2346' },
      ],
      invitations: [
        { id: 'i1', slug: 'ava-7th', title: 'Ava turns 7', status: 'published', deleted_at: null },
        { id: 'i2', slug: 'old', title: 'Baptism', status: 'draft', deleted_at: '2026-01-01T00:00:00Z' },
      ],
      rsvp_responses: [{ id: 'r1', invitation_id: 'i1', guest_id: 'g1' }],
      profiles: [{ id: 'u1', email: 'a@b.c', display_name: null, role: 'admin' }],
    },
    createdAt: new Date('2026-12-29T07:05:00Z'),
    sourceUrl: 'https://x.supabase.co',
    appVersion: '0.1.0',
  });
}

describe('backup format', () => {
  it('builds the documented envelope with tables in restore order and counts', () => {
    const b = sample();
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.version).toBe(1);
    expect(b.created_at).toBe('2026-12-29T07:05:00.000Z');
    expect(Object.keys(b.tables)).toEqual(['invitations', 'guests', 'rsvp_responses', 'profiles']);
    expect(b.counts).toEqual({ invitations: 2, guests: 2, rsvp_responses: 1, profiles: 1 });
  });

  it('orders tables by foreign keys and drops unknown names', () => {
    expect(
      orderTables(['wishes', 'guests', 'bogus', 'invitations', 'event_categories', 'audit_logs']),
    ).toEqual(['event_categories', 'invitations', 'guests', 'wishes', 'audit_logs']);
    // parents always come before children
    const idx = (t: string) => RESTORE_TABLES.indexOf(t as (typeof RESTORE_TABLES)[number]);
    expect(idx('invitations')).toBeLessThan(idx('invitation_sections'));
    expect(idx('invitation_sections')).toBeLessThan(idx('media_usages'));
    expect(idx('media_files')).toBeLessThan(idx('media_usages'));
    expect(idx('guests')).toBeLessThan(idx('rsvp_responses'));
    expect(idx('guests')).toBeLessThan(idx('wishes'));
  });

  it('round-trips through JSON and validates', () => {
    const res = parseBackupText(JSON.stringify(sample()));
    expect(res.ok).toBe(true);
  });

  it('rejects foreign, newer, damaged or empty files with plain messages', () => {
    expect(parseBackupText('not json')).toMatchObject({
      ok: false,
      error: expect.stringMatching(/not valid JSON/),
    });
    expect(parseBackup({ format: 'other' })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/not a backup/),
    });
    expect(parseBackup({ ...sample(), version: 2 })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/different version/),
    });
    expect(parseBackup({ ...sample(), tables: { guests: 'x' } })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/damaged/),
    });
    expect(parseBackup({ ...sample(), tables: { profiles: [] } })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/no restorable|does not contain any restorable/),
    });
    const dup = sample();
    dup.tables.invitations = [{ id: 'i1' }, { id: 'i1' }];
    expect(parseBackup(dup)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/same invitation twice/),
    });
  });

  it('names files invitation-backup-YYYYMMDD-HHmm (local time)', () => {
    const d = new Date(2026, 11, 9, 7, 5);
    expect(backupFileName(d)).toBe('invitation-backup-20261209-0705.json');
    expect(backupFileName(d, 'zip')).toBe('invitation-backup-20261209-0705.zip');
  });

  it('lists invitations with guest/RSVP counts and trash state', () => {
    const list = listBackupInvitations(sample());
    expect(list.map((i) => i.title)).toEqual(['Ava turns 7', 'Baptism']);
    expect(list[0]).toMatchObject({ slug: 'ava-7th', guests: 2, responses: 1, trashed: false });
    expect(list[1]).toMatchObject({ trashed: true, guests: 0 });
  });

  it('computes the preview from a skip dry run', () => {
    const b = sample();
    const dry = {
      tables: {
        invitations: { rows: 2, inserted: 1, updated: 0, skipped: 1, matched: 0, conflicts: 0 },
        guests: { rows: 2, inserted: 1, updated: 0, skipped: 0, matched: 0, conflicts: 1 },
      },
    } as unknown as RestoreResult;
    expect(previewRows(b, dry)).toEqual([
      { table: 'invitations', label: 'Invitations', inFile: 2, existing: 1, added: 1, conflicts: 0 },
      { table: 'guests', label: 'Guests', inFile: 2, existing: 0, added: 1, conflicts: 1 },
      { table: 'rsvp_responses', label: 'RSVP responses', inFile: 1, existing: 0, added: 0, conflicts: 0 },
    ]);
  });
});

describe('media manifest', () => {
  const rows = [
    {
      id: 'm1',
      kind: 'image',
      storage_bucket: 'media',
      storage_key: 'm1/main.webp',
      mime_type: 'image/webp',
      size_bytes: 1000,
      variants: { thumb: { key: 'm1/thumb.webp', url: 'https://x/t.webp' } },
    },
    {
      id: 'm2',
      kind: 'video',
      storage_key: 'm2/clip.mp4',
      mime_type: null,
      size_bytes: 9000,
      variants: { poster: { key: 'm2/poster.webp' } },
    },
    {
      id: 'm3',
      kind: 'embed',
      storage_key: null,
      embed_url: 'https://youtu.be/x',
      variants: { provider: 'youtube' },
    },
    { id: 'm4', kind: 'image', storage_key: 'm1/main.webp', variants: {} }, // duplicate key
  ];

  it('collects main files and thumbnail/poster variants once', () => {
    const objs = mediaObjects(rows);
    expect(objs.map((o) => o.key)).toEqual([
      'm1/main.webp',
      'm1/thumb.webp',
      'm2/clip.mp4',
      'm2/poster.webp',
    ]);
    expect(objs.find((o) => o.key === 'm2/clip.mp4')?.contentType).toBe('video/mp4');
    expect(objs.find((o) => o.key === 'm1/thumb.webp')?.contentType).toBe('image/webp');
    expect(estimateMediaBytes(objs)).toBe(11000);
  });

  it('maps storage keys to safe ZIP paths and back', () => {
    expect(zipEntryName({ bucket: 'media', key: 'a/b.webp' })).toBe('media/a/b.webp');
    expect(mediaFromZipEntry('media/a/b.webp')).toEqual({ bucket: 'media', key: 'a/b.webp' });
    expect(mediaFromZipEntry(zipEntryName({ bucket: 'other', key: 'x.png' }))).toEqual({
      bucket: 'other',
      key: 'x.png',
    });
    expect(mediaFromZipEntry('media/../etc/passwd')).toBeNull();
    expect(mediaFromZipEntry('media//x')).toBeNull();
    expect(mediaFromZipEntry('media/')).toBeNull();
    expect(mediaFromZipEntry('backup.json')).toBeNull();
  });
});

describe('zip', () => {
  it('writes a streaming ZIP that reads back as backup.json + media', async () => {
    const zip = new ZipBuilder();
    zip.addText('backup.json', JSON.stringify(sample()));
    zip.addFile('media/m1/main.webp', new Uint8Array([1, 2, 3]));
    const chunks = await zip.finish();
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of chunks) {
      bytes.set(c, o);
      o += c.length;
    }
    expect(looksLikeZip(bytes)).toBe(true);
    const read = readBackupZip(bytes);
    expect(parseBackupText(read.backupText ?? '').ok).toBe(true);
    expect(read.media).toEqual([{ bucket: 'media', key: 'm1/main.webp', data: new Uint8Array([1, 2, 3]) }]);
  });

  it('ignores unsafe entries and reports a missing backup.json', () => {
    const bytes = zipSync({ 'media/../x': strToU8('x'), 'notes.txt': strToU8('hi') });
    const read = readBackupZip(bytes);
    expect(read.backupText).toBeNull();
    expect(read.media).toEqual([]);
    expect(read.ignored.sort()).toEqual(['media/../x', 'notes.txt']);
    expect(looksLikeZip(strToU8('{"format"'))).toBe(false);
  });
});
