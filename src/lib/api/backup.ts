import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabase } from '@/lib/supabase';
import { envResult } from '@/lib/env';
import type { Json } from '@/lib/database.types';
import { version as APP_VERSION } from '../../../package.json';
import {
  OPTIONAL_TABLES,
  PROFILE_COLUMNS,
  RESTORE_TABLES,
  TABLE_ORDER_COLUMN,
  ZIP_BACKUP_ENTRY,
  buildBackup,
  mediaObjects,
  zipEntryName,
  type BackupFile,
  type BackupRow,
  type BackupTable,
  type MediaObject,
  type RestoreResult,
  type RestoreStrategy,
} from '@/features/backup/format';
import { ZipBuilder, type ZipMediaEntry } from '@/features/backup/zip';

/**
 * Backup & recovery API. Everything runs in the admin's browser with their
 * own session (RLS: admins can read every row); no service-role key exists
 * in the front end. Restores go through the restore_backup() RPC, which is
 * one database transaction.
 */
const PAGE = 1000;

/** Table names are dynamic here, so use an untyped view of the client. */
function db(): SupabaseClient {
  return requireSupabase() as unknown as SupabaseClient;
}

function isMissingTable(err: { code?: string; message?: string }): boolean {
  return (
    err.code === 'PGRST205' || err.code === '42P01' || /does not exist|schema cache/i.test(err.message ?? '')
  );
}

/** Every row of a table, 1000 at a time in primary-key order. null = table does not exist (optional tables). */
export async function fetchAllRows(
  table: BackupTable,
  columns = '*',
  onPage?: (fetched: number) => void,
): Promise<BackupRow[] | null> {
  const rows: BackupRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from(table)
      .select(columns)
      .order(TABLE_ORDER_COLUMN[table], { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) {
      if (OPTIONAL_TABLES.includes(table) && isMissingTable(error)) return null;
      throw error;
    }
    const page = (data ?? []) as unknown as BackupRow[];
    rows.push(...page);
    onPage?.(rows.length);
    if (page.length < PAGE) break;
  }
  return rows;
}

export interface ExportProgress {
  table: BackupTable;
  index: number;
  total: number;
  rows: number;
}

export async function createBackup(opts: {
  includeAuditLogs: boolean;
  onProgress?: (p: ExportProgress) => void;
}): Promise<BackupFile> {
  const plan: { table: BackupTable; columns: string }[] = [
    ...RESTORE_TABLES.map((t) => ({ table: t as BackupTable, columns: '*' })),
    { table: 'profiles', columns: PROFILE_COLUMNS },
    ...(opts.includeAuditLogs ? [{ table: 'audit_logs' as const, columns: '*' }] : []),
  ];
  const tables: Partial<Record<BackupTable, BackupRow[]>> = {};
  for (const [index, { table, columns }] of plan.entries()) {
    opts.onProgress?.({ table, index, total: plan.length, rows: 0 });
    const rows = await fetchAllRows(table, columns, (n) =>
      opts.onProgress?.({ table, index, total: plan.length, rows: n }),
    );
    if (rows) tables[table] = rows;
  }
  return buildBackup({
    tables,
    createdAt: new Date(),
    sourceUrl: envResult.ok ? envResult.env.VITE_SUPABASE_URL : '',
    appVersion: APP_VERSION,
  });
}

/** Triggers a browser download for a Blob. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function backupToJsonBlob(backup: BackupFile): Blob {
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
}

async function downloadObject(obj: Pick<MediaObject, 'bucket' | 'key'>): Promise<Uint8Array> {
  const { data, error } = await db().storage.from(obj.bucket).download(obj.key);
  if (error || !data) throw error ?? new Error('Download failed');
  return new Uint8Array(await data.arrayBuffer());
}

export interface ZipProgress {
  done: number;
  total: number;
  bytes: number;
  current: string | null;
}

/**
 * ZIP with backup.json + media/<storage key> for every stored file and its
 * thumbnail/poster. Files are fetched one by one and appended to a
 * streaming ZIP; missing objects are listed instead of failing the backup.
 */
export async function createMediaZip(
  backup: BackupFile,
  opts: { onProgress?: (p: ZipProgress) => void; signal?: AbortSignal } = {},
): Promise<{ blob: Blob; missing: string[]; files: number }> {
  const objects = mediaObjects(backup.tables.media_files ?? []);
  const zip = new ZipBuilder();
  zip.addText(ZIP_BACKUP_ENTRY, JSON.stringify(backup));
  const missing: string[] = [];
  let files = 0;
  for (const [i, obj] of objects.entries()) {
    if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    opts.onProgress?.({ done: i, total: objects.length, bytes: zip.size, current: obj.key });
    try {
      zip.addFile(zipEntryName(obj), await downloadObject(obj));
      files++;
    } catch {
      missing.push(obj.key);
    }
  }
  opts.onProgress?.({ done: objects.length, total: objects.length, bytes: zip.size, current: null });
  const chunks = await zip.finish();
  return { blob: new Blob(chunks as BlobPart[], { type: 'application/zip' }), missing, files };
}

export interface MediaUploadResult {
  uploaded: number;
  existed: number;
  failed: { key: string; message: string }[];
}

/** Re-uploads files from a backup ZIP that are missing in Storage (never replaces existing files). */
export async function uploadMissingMedia(
  entries: ZipMediaEntry[],
  contentTypes: Map<string, string>,
  onProgress?: (done: number, total: number) => void,
): Promise<MediaUploadResult> {
  const result: MediaUploadResult = { uploaded: 0, existed: 0, failed: [] };
  for (const [i, e] of entries.entries()) {
    onProgress?.(i, entries.length);
    const { error } = await db()
      .storage.from(e.bucket)
      .upload(e.key, new Blob([e.data as BlobPart]), {
        upsert: false,
        contentType: contentTypes.get(`${e.bucket}/${e.key}`) ?? undefined,
        cacheControl: '31536000',
      });
    if (!error) result.uploaded++;
    else {
      const err = error as { message?: string; statusCode?: string | number; status?: number };
      if (String(err.statusCode ?? err.status) === '409' || /exist|duplicate/i.test(err.message ?? '')) {
        result.existed++;
      } else {
        result.failed.push({ key: e.key, message: err.message ?? 'Upload failed' });
      }
    }
  }
  onProgress?.(entries.length, entries.length);
  return result;
}

export async function runRestore(
  backup: BackupFile,
  strategy: RestoreStrategy,
  dryRun: boolean,
): Promise<RestoreResult> {
  const { data, error } = await requireSupabase().rpc('restore_backup', {
    p_data: backup as unknown as Json,
    p_strategy: strategy,
    p_dry_run: dryRun,
  });
  if (error) throw error;
  return data as unknown as RestoreResult;
}

/** Which of these invitation ids still exist here. */
export async function existingInvitationIds(ids: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await requireSupabase()
      .from('invitations')
      .select('id')
      .in('id', ids.slice(i, i + 200));
    if (error) throw error;
    for (const r of data ?? []) found.add(r.id);
  }
  return found;
}

export interface RecoveryCounts {
  archived: number;
  trashed: number;
}

export async function fetchRecoveryCounts(): Promise<RecoveryCounts> {
  const sb = requireSupabase();
  const [archived, trashed] = await Promise.all([
    sb
      .from('invitations')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'archived')
      .is('deleted_at', null),
    sb.from('invitations').select('id', { count: 'exact', head: true }).not('deleted_at', 'is', null),
  ]);
  if (archived.error) throw archived.error;
  if (trashed.error) throw trashed.error;
  return { archived: archived.count ?? 0, trashed: trashed.count ?? 0 };
}
