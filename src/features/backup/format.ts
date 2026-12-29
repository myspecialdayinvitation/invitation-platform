import { z } from 'zod';

/**
 * Backup file format (pure, framework-free so it can be unit-tested).
 *
 * {
 *   format: 'invitation-platform-backup', version: 1, created_at, source_url, app_version,
 *   tables: { <table>: Row[] }, counts: { <table>: number }
 * }
 *
 * `tables` holds every column of every row exactly as returned by PostgREST
 * (to_jsonb), so restore_backup() can re-insert rows unchanged.
 */
export const BACKUP_FORMAT = 'invitation-platform-backup';
export const BACKUP_VERSION = 1;

/** Tables restore_backup() understands, in foreign-key order. */
export const RESTORE_TABLES = [
  'event_categories',
  'templates',
  'section_snippets',
  'media_files',
  'invitations',
  'event_details',
  'theme_settings',
  'rsvp_settings',
  'invitation_sections',
  'program_items',
  'media_usages',
  'guests',
  'rsvp_responses',
  'wishes',
] as const;
export type RestoreTable = (typeof RESTORE_TABLES)[number];

/** Exported for reference only - never restored. */
export const METADATA_TABLES = ['profiles', 'audit_logs'] as const;
export type MetadataTable = (typeof METADATA_TABLES)[number];
export type BackupTable = RestoreTable | MetadataTable;

/** Tables that may not exist yet on an older database (skipped on export if missing). */
export const OPTIONAL_TABLES: readonly BackupTable[] = ['wishes'];

/** Primary key used to page through each table in a stable order. */
export const TABLE_ORDER_COLUMN: Record<BackupTable, string> = {
  event_categories: 'id',
  templates: 'id',
  section_snippets: 'id',
  media_files: 'id',
  invitations: 'id',
  event_details: 'invitation_id',
  theme_settings: 'invitation_id',
  rsvp_settings: 'invitation_id',
  invitation_sections: 'id',
  program_items: 'id',
  media_usages: 'id',
  guests: 'id',
  rsvp_responses: 'id',
  wishes: 'id',
  profiles: 'id',
  audit_logs: 'id',
};

/** Columns exported for profiles: just enough to remap user references. */
export const PROFILE_COLUMNS = 'id, email, display_name, role';

export const TABLE_LABELS: Record<BackupTable, string> = {
  event_categories: 'Event categories',
  templates: 'Templates',
  section_snippets: 'Reusable sections',
  media_files: 'Media files (records)',
  invitations: 'Invitations',
  event_details: 'Event details',
  theme_settings: 'Themes',
  rsvp_settings: 'RSVP settings',
  invitation_sections: 'Invitation sections',
  program_items: 'Program items',
  media_usages: 'Media links',
  guests: 'Guests',
  rsvp_responses: 'RSVP responses',
  wishes: 'Wishes',
  profiles: 'Admin accounts (reference only)',
  audit_logs: 'Activity log (reference only)',
};

/** Exported tables in display/restore order; unknown names are dropped. */
export function orderTables(names: Iterable<string>): BackupTable[] {
  const all: readonly string[] = [...RESTORE_TABLES, ...METADATA_TABLES];
  const set = new Set(names);
  return all.filter((t) => set.has(t)) as BackupTable[];
}

export function isRestoreTable(name: string): name is RestoreTable {
  return (RESTORE_TABLES as readonly string[]).includes(name);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
const rowSchema = z.record(z.string(), z.unknown());

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  created_at: z.string().min(1),
  source_url: z.string().optional().nullable(),
  app_version: z.string().optional().nullable(),
  tables: z.record(z.string(), z.array(rowSchema)),
  counts: z.record(z.string(), z.number()).optional(),
});
export type BackupFile = z.infer<typeof backupSchema>;
export type BackupRow = Record<string, unknown>;

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

/** Validates parsed JSON. Messages are written for the admin, not developers. */
export function parseBackup(json: unknown): ParseResult {
  if (!json || typeof json !== 'object') return { ok: false, error: 'This file does not contain a backup.' };
  const obj = json as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'This is not a backup made by this site (unknown file format).' };
  }
  if (obj.version !== BACKUP_VERSION) {
    return {
      ok: false,
      error: `This backup was made by a different version of the site (format version ${String(obj.version)}).`,
    };
  }
  const res = backupSchema.safeParse(json);
  if (!res.success) {
    const issue = res.error.issues[0];
    return {
      ok: false,
      error: `The backup file is damaged or incomplete${issue ? ` (${issue.path.join('.') || 'file'}: ${issue.message})` : ''}.`,
    };
  }
  const restorable = Object.keys(res.data.tables).filter(isRestoreTable);
  if (!restorable.length) return { ok: false, error: 'The backup does not contain any restorable data.' };
  const ids = new Set<string>();
  for (const row of res.data.tables.invitations ?? []) {
    if (typeof row.id !== 'string') return { ok: false, error: 'An invitation in the backup has no id.' };
    if (ids.has(row.id)) return { ok: false, error: 'The backup contains the same invitation twice.' };
    ids.add(row.id);
  }
  return { ok: true, backup: res.data };
}

/** Parses the text of a .json backup. */
export function parseBackupText(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: 'This file is not valid JSON. Choose a .json or .zip backup made on this page.',
    };
  }
  return parseBackup(json);
}

export function countRows(tables: Record<string, unknown[]>): Record<string, number> {
  return Object.fromEntries(orderTables(Object.keys(tables)).map((t) => [t, tables[t]?.length ?? 0]));
}

/** Builds the file object (metadata + tables + counts). */
export function buildBackup(opts: {
  tables: Partial<Record<BackupTable, BackupRow[]>>;
  createdAt: Date;
  sourceUrl: string;
  appVersion: string;
}): BackupFile {
  const tables: Record<string, BackupRow[]> = {};
  for (const t of orderTables(Object.keys(opts.tables))) tables[t] = opts.tables[t] ?? [];
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    created_at: opts.createdAt.toISOString(),
    source_url: opts.sourceUrl,
    app_version: opts.appVersion,
    tables,
    counts: countRows(tables),
  };
}

// ---------------------------------------------------------------------------
// File naming
// ---------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');

/** invitation-backup-YYYYMMDD-HHmm.json (local time of the admin's device). */
export function backupFileName(date: Date, ext: 'json' | 'zip' = 'json'): string {
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `invitation-backup-${stamp}.${ext}`;
}

// ---------------------------------------------------------------------------
// Invitations in a backup (preview)
// ---------------------------------------------------------------------------
export interface BackupInvitation {
  id: string;
  title: string;
  slug: string;
  status: string;
  trashed: boolean;
  guests: number;
  responses: number;
}

export function listBackupInvitations(backup: BackupFile): BackupInvitation[] {
  const guestCount = new Map<string, number>();
  for (const g of backup.tables.guests ?? []) {
    const id = String(g.invitation_id ?? '');
    guestCount.set(id, (guestCount.get(id) ?? 0) + 1);
  }
  const rsvpCount = new Map<string, number>();
  for (const r of backup.tables.rsvp_responses ?? []) {
    const id = String(r.invitation_id ?? '');
    rsvpCount.set(id, (rsvpCount.get(id) ?? 0) + 1);
  }
  return (backup.tables.invitations ?? [])
    .map((r) => {
      const id = String(r.id);
      return {
        id,
        title: typeof r.title === 'string' ? r.title : '(untitled)',
        slug: typeof r.slug === 'string' ? r.slug : '',
        status: typeof r.status === 'string' ? r.status : 'draft',
        trashed: typeof r.deleted_at === 'string' && r.deleted_at !== '',
        guests: guestCount.get(id) ?? 0,
        responses: rsvpCount.get(id) ?? 0,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

// ---------------------------------------------------------------------------
// Media (ZIP)
// ---------------------------------------------------------------------------
export const ZIP_WARN_BYTES = 300 * 1024 * 1024;
export const MEDIA_PREFIX = 'media/';
export const ZIP_BACKUP_ENTRY = 'backup.json';

export interface MediaObject {
  bucket: string;
  key: string;
  /** best-known content type */
  contentType: string;
  /** size from the database (main file only; variants unknown) */
  size: number | null;
}

const EXT_TYPES: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  avif: 'image/avif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
};

export function guessContentType(key: string): string {
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TYPES[ext] ?? 'application/octet-stream';
}

function variantKey(variants: unknown, name: 'thumb' | 'poster'): string | null {
  if (!variants || typeof variants !== 'object') return null;
  const v = (variants as Record<string, unknown>)[name];
  if (!v || typeof v !== 'object') return null;
  const key = (v as Record<string, unknown>).key;
  return typeof key === 'string' && key ? key : null;
}

/** Every stored object (main file + thumb/poster variants) referenced by media_files rows. */
export function mediaObjects(rows: BackupRow[]): MediaObject[] {
  const out = new Map<string, MediaObject>();
  for (const r of rows) {
    const bucket = typeof r.storage_bucket === 'string' && r.storage_bucket ? r.storage_bucket : 'media';
    const main = typeof r.storage_key === 'string' && r.storage_key ? r.storage_key : null;
    if (main && !out.has(`${bucket}/${main}`)) {
      out.set(`${bucket}/${main}`, {
        bucket,
        key: main,
        contentType: typeof r.mime_type === 'string' && r.mime_type ? r.mime_type : guessContentType(main),
        size: typeof r.size_bytes === 'number' ? r.size_bytes : null,
      });
    }
    for (const name of ['thumb', 'poster'] as const) {
      const key = variantKey(r.variants, name);
      if (key && !out.has(`${bucket}/${key}`)) {
        out.set(`${bucket}/${key}`, { bucket, key, contentType: guessContentType(key), size: null });
      }
    }
  }
  return [...out.values()];
}

/** Rough size of a media ZIP: main files from the DB + ~10% for thumbnails/posters. */
export function estimateMediaBytes(objects: MediaObject[]): number {
  const main = objects.reduce((sum, o) => sum + (o.size ?? 0), 0);
  return Math.round(main * 1.1);
}

/** Path inside the ZIP; non-default buckets get their own folder. */
export function zipEntryName(obj: Pick<MediaObject, 'bucket' | 'key'>): string {
  return obj.bucket === 'media' ? `${MEDIA_PREFIX}${obj.key}` : `${MEDIA_PREFIX}@${obj.bucket}/${obj.key}`;
}

/** Inverse of zipEntryName; null for anything that is not a safe media path. */
export function mediaFromZipEntry(name: string): { bucket: string; key: string } | null {
  if (!name.startsWith(MEDIA_PREFIX) || name.endsWith('/')) return null;
  let rest = name.slice(MEDIA_PREFIX.length);
  let bucket = 'media';
  if (rest.startsWith('@')) {
    const slash = rest.indexOf('/');
    if (slash < 2) return null;
    bucket = rest.slice(1, slash);
    rest = rest.slice(slash + 1);
  }
  if (!rest || rest.startsWith('/') || rest.split('/').some((p) => p === '..' || p === '.' || p === ''))
    return null;
  if (!/^[a-z0-9_-]+$/i.test(bucket)) return null;
  return { bucket, key: rest };
}

// ---------------------------------------------------------------------------
// restore_backup() result
// ---------------------------------------------------------------------------
export interface TableResult {
  rows: number;
  inserted: number;
  updated: number;
  skipped: number;
  matched: number;
  conflicts: number;
}

export interface RestoreConflict {
  table: string;
  id: unknown;
  label: string | null;
  kind: 'duplicate' | 'missing_parent' | 'rejected';
  constraint: string | null;
  message: string;
}

export interface RestoreResult {
  strategy: RestoreStrategy;
  dry_run: boolean;
  tables: Partial<Record<RestoreTable, TableResult>>;
  conflicts: RestoreConflict[];
  conflict_count: number;
  inserted: number;
  updated: number;
  remapped_user_refs: number;
  ignored_tables: string[];
  created_invitations: { id: string; slug: string; title: string }[];
}

export type RestoreStrategy = 'skip' | 'overwrite' | 'copy';

export const STRATEGIES: { value: RestoreStrategy; label: string; description: string }[] = [
  {
    value: 'skip',
    label: 'Only add what is missing (recommended)',
    description:
      'Items that are still here are left exactly as they are. Anything that was deleted comes back as it was in the backup.',
  },
  {
    value: 'overwrite',
    label: 'Replace existing items with the backup',
    description:
      'Items that are still here are changed back to how they were in the backup. Changes made since the backup are lost. Items created after the backup are kept.',
  },
  {
    value: 'copy',
    label: 'Restore invitations as new copies',
    description:
      'Every invitation in the backup is added again as a new draft (address ending in “-restored”), with its guests, RSVPs and wishes. Guests get new codes, so old personal links do not open the copy. Nothing existing is changed.',
  },
];

/** Word the admin types to confirm an overwrite. */
export const OVERWRITE_CONFIRM_WORD = 'overwrite';

export interface PreviewRow {
  table: RestoreTable;
  label: string;
  inFile: number;
  existing: number;
  added: number;
  conflicts: number;
}

/** Per-table preview from a dry run with the 'skip' strategy (new = inserted, existing = skipped). */
export function previewRows(backup: BackupFile, dryRun: RestoreResult): PreviewRow[] {
  return RESTORE_TABLES.filter((t) => (backup.tables[t]?.length ?? 0) > 0).map((t) => {
    const r = dryRun.tables[t];
    return {
      table: t,
      label: TABLE_LABELS[t],
      inFile: backup.tables[t]?.length ?? 0,
      existing: r ? r.skipped + r.updated : 0,
      added: r ? r.inserted : 0,
      conflicts: r ? r.conflicts : 0,
    };
  });
}

export function sumResult(result: RestoreResult): { inserted: number; updated: number; skipped: number } {
  return Object.values(result.tables).reduce(
    (acc, r) => ({
      inserted: acc.inserted + (r?.inserted ?? 0),
      updated: acc.updated + (r?.updated ?? 0),
      skipped: acc.skipped + (r?.skipped ?? 0),
    }),
    { inserted: 0, updated: 0, skipped: 0 },
  );
}
