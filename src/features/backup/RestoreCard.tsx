import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, RotateCcw, TriangleAlert, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge, Card } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { toAppError } from '@/lib/errors';
import { cn, formatBytes, formatDateTime, formatNumber } from '@/lib/utils';
import { envResult } from '@/lib/env';
import {
  OVERWRITE_CONFIRM_WORD,
  RESTORE_TABLES,
  STRATEGIES,
  TABLE_LABELS,
  listBackupInvitations,
  mediaObjects,
  parseBackupText,
  previewRows,
  type BackupFile,
  type BackupInvitation,
  type RestoreResult,
  type RestoreStrategy,
} from './format';
import { looksLikeZip, readBackupZip, type ZipMediaEntry } from './zip';
import {
  existingInvitationIds,
  runRestore,
  uploadMissingMedia,
  type MediaUploadResult,
} from '@/lib/api/backup';

interface Loaded {
  fileName: string;
  fileSize: number;
  backup: BackupFile;
  media: ZipMediaEntry[];
  preview: RestoreResult;
  invitations: (BackupInvitation & { exists: boolean })[];
}

type Phase = 'idle' | 'reading' | 'ready' | 'restoring' | 'done';

const STATUS_TONE: Record<string, 'success' | 'neutral' | 'warning'> = {
  published: 'success',
  draft: 'neutral',
  archived: 'warning',
};

async function readFile(file: File): Promise<{ backup: BackupFile; media: ZipMediaEntry[] }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  let media: ZipMediaEntry[] = [];
  if (looksLikeZip(bytes.subarray(0, 4))) {
    const zip = readBackupZip(bytes);
    if (!zip.backupText)
      throw new Error('This ZIP does not contain backup.json. Choose a ZIP made on this page.');
    text = zip.backupText;
    media = zip.media;
  } else {
    text = new TextDecoder().decode(bytes);
  }
  const parsed = parseBackupText(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return { backup: parsed.backup, media };
}

/** "Restore from backup": upload, preview (dry run), choose strategy, confirm, restore. */
export function RestoreCard() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [strategy, setStrategy] = useState<RestoreStrategy>('skip');
  const [confirmText, setConfirmText] = useState('');
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [mediaResult, setMediaResult] = useState<MediaUploadResult | null>(null);

  function reset() {
    setPhase('idle');
    setError(null);
    setLoaded(null);
    setStrategy('skip');
    setConfirmText('');
    setResult(null);
    setMediaResult(null);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setPhase('reading');
    setError(null);
    setResult(null);
    setMediaResult(null);
    try {
      setProgress('Checking the file…');
      const { backup, media } = await readFile(file);
      setProgress('Comparing with the current data…');
      const invitations = listBackupInvitations(backup);
      const [preview, existing] = await Promise.all([
        runRestore(backup, 'skip', true),
        existingInvitationIds(invitations.map((i) => i.id)),
      ]);
      setLoaded({
        fileName: file.name,
        fileSize: file.size,
        backup,
        media,
        preview,
        invitations: invitations.map((i) => ({ ...i, exists: existing.has(i.id) })),
      });
      setPhase('ready');
    } catch (err) {
      setError(toAppError(err, 'Could not read this backup.').message);
      setPhase('idle');
      if (inputRef.current) inputRef.current.value = '';
    } finally {
      setProgress(null);
    }
  }

  async function restore() {
    if (!loaded) return;
    setPhase('restoring');
    try {
      if (loaded.media.length) {
        const types = new Map(
          mediaObjects(loaded.backup.tables.media_files ?? []).map((o) => [
            `${o.bucket}/${o.key}`,
            o.contentType,
          ]),
        );
        const up = await uploadMissingMedia(loaded.media, types, (done, total) =>
          setProgress(`Uploading missing media files ${done}/${total}…`),
        );
        setMediaResult(up);
      }
      setProgress('Restoring data…');
      const res = await runRestore(loaded.backup, strategy, false);
      setResult(res);
      setPhase('done');
      toast.success(
        res.conflict_count
          ? `Backup restored with ${res.conflict_count} item(s) skipped because of conflicts.`
          : 'Backup restored.',
      );
    } catch (err) {
      setPhase('ready');
      toast.error(toAppError(err, 'The restore failed. Nothing was changed.').message);
    } finally {
      setProgress(null);
    }
  }

  const otherProject =
    loaded?.backup.source_url && envResult.ok && loaded.backup.source_url !== envResult.env.VITE_SUPABASE_URL;
  const rows = loaded ? previewRows(loaded.backup, loaded.preview) : [];
  const canRestore =
    phase === 'ready' &&
    (strategy !== 'overwrite' || confirmText.trim().toLowerCase() === OVERWRITE_CONFIRM_WORD);

  return (
    <Card className="space-y-5 p-5" data-testid="restore-card">
      <div>
        <h2 className="flex items-center gap-2 font-medium">
          <RotateCcw className="size-4" aria-hidden /> Restore from backup
        </h2>
        <p className="text-muted mt-1 text-sm">
          Choose a backup file. You will see what is in it and what would change before anything is restored.
        </p>
      </div>

      {phase !== 'done' ? (
        <div className="space-y-1.5">
          <label htmlFor={inputId} className="text-ink-soft block text-sm font-medium">
            Backup file (.json or .zip)
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".json,.zip,application/json,application/zip"
            disabled={phase === 'reading' || phase === 'restoring'}
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="border-line-strong bg-surface file:bg-accent-soft file:text-accent-ink block w-full rounded-xl border p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-1.5 file:font-medium"
          />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="bg-danger-soft text-danger flex items-start gap-2 rounded-xl p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
      {progress ? (
        <p className="text-muted text-sm" aria-live="polite">
          {progress}
        </p>
      ) : null}

      {loaded && phase !== 'done' ? (
        <div className="space-y-5" data-testid="restore-preview">
          <dl className="text-ink-soft grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted inline">File: </dt>
              <dd className="inline break-all">
                {loaded.fileName} ({formatBytes(loaded.fileSize)})
              </dd>
            </div>
            <div>
              <dt className="text-muted inline">Made on: </dt>
              <dd className="inline">{formatDateTime(loaded.backup.created_at)}</dd>
            </div>
            {loaded.media.length ? (
              <div>
                <dt className="text-muted inline">Media files in ZIP: </dt>
                <dd className="inline">{formatNumber(loaded.media.length)}</dd>
              </div>
            ) : null}
          </dl>
          {otherProject ? (
            <p className="bg-warning-soft text-warning rounded-xl p-3 text-sm" role="note">
              This backup comes from a different Supabase project. Admin accounts are not part of a backup –
              items created by unknown accounts will be owned by you.
              {!loaded.media.length && (loaded.backup.tables.media_files?.length ?? 0) > 0
                ? ' Photos are only restored if you use the ZIP backup that includes media files.'
                : ''}
            </p>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <caption className="text-ink-soft mb-2 text-left font-medium">What is in this backup</caption>
              <thead className="text-muted border-line border-b text-xs uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Data
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    In file
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Already here
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Missing (new)
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    Conflicts
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.table} className="border-line border-b last:border-0" data-table={r.table}>
                    <th scope="row" className="py-2 pr-3 font-normal">
                      {r.label}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.inFile)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.existing)}</td>
                    <td className="px-3 py-2 text-right tabular-nums" data-testid={`preview-new-${r.table}`}>
                      {formatNumber(r.added)}
                    </td>
                    <td
                      className={cn(
                        'py-2 pl-3 text-right tabular-nums',
                        r.conflicts && 'text-warning font-medium',
                      )}
                    >
                      {formatNumber(r.conflicts)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loaded.preview.conflict_count ? (
              <p className="text-muted mt-2 text-sm">
                Conflicts are items that clash with something already here (for example the same web address
                or guest code). They are skipped; everything else is restored.
              </p>
            ) : null}
          </div>

          {loaded.invitations.length ? (
            <div>
              <h3 className="text-ink-soft mb-2 text-sm font-medium">
                Invitations in this backup ({loaded.invitations.length})
              </h3>
              <ul className="border-line divide-line max-h-72 divide-y overflow-y-auto rounded-xl border">
                {loaded.invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="text-ink min-w-0 flex-1 truncate font-medium">{inv.title}</span>
                    <span className="text-muted truncate text-xs">/{inv.slug}</span>
                    <Badge tone={STATUS_TONE[inv.status] ?? 'neutral'}>{inv.status}</Badge>
                    {inv.trashed ? <Badge tone="danger">in trash</Badge> : null}
                    <Badge tone={inv.exists ? 'neutral' : 'accent'}>
                      {inv.exists ? 'still here' : 'missing'}
                    </Badge>
                    <span className="text-muted text-xs">
                      {inv.guests} guest(s), {inv.responses} RSVP(s)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-ink-soft mb-1 text-sm font-medium">
              How should the backup be restored?
            </legend>
            {STRATEGIES.map((s) => (
              <label
                key={s.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3',
                  strategy === s.value ? 'border-accent bg-accent-soft/40' : 'border-line',
                )}
              >
                <input
                  type="radio"
                  name="restore-strategy"
                  value={s.value}
                  checked={strategy === s.value}
                  onChange={() => {
                    setStrategy(s.value);
                    setConfirmText('');
                  }}
                  className="accent-accent mt-1 size-4 shrink-0"
                />
                <span className="min-w-0">
                  <span className="text-ink block text-sm font-medium">{s.label}</span>
                  <span className="text-muted block text-sm">{s.description}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {strategy === 'overwrite' ? (
            <TextField
              label={`Type “${OVERWRITE_CONFIRM_WORD}” to confirm`}
              hint="Existing items listed as “already here” will be replaced by the version in the backup."
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
            />
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={reset} disabled={phase === 'restoring'}>
              Cancel
            </Button>
            <Button
              variant={strategy === 'overwrite' ? 'danger' : 'primary'}
              onClick={restore}
              loading={phase === 'restoring'}
              disabled={!canRestore}
            >
              Restore backup
            </Button>
          </div>
        </div>
      ) : null}

      {phase === 'done' && result ? (
        <div className="space-y-4" data-testid="restore-result">
          <p
            className="bg-success-soft text-success flex items-start gap-2 rounded-xl p-3 text-sm"
            role="status"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            Restore finished: {formatNumber(result.inserted)} item(s) added, {formatNumber(result.updated)}{' '}
            replaced
            {result.conflict_count
              ? `, ${formatNumber(result.conflict_count)} skipped because of conflicts`
              : ''}
            .
          </p>
          {mediaResult ? (
            <p className="text-muted text-sm">
              Media files: {mediaResult.uploaded} uploaded, {mediaResult.existed} were already there
              {mediaResult.failed.length ? `, ${mediaResult.failed.length} failed` : ''}.
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[24rem] text-left text-sm">
              <thead className="text-muted border-line border-b text-xs uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Data
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Added
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Replaced
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Unchanged
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    Conflicts
                  </th>
                </tr>
              </thead>
              <tbody>
                {RESTORE_TABLES.filter((t) => result.tables[t]).map((t) => {
                  const r = result.tables[t]!;
                  return (
                    <tr key={t} className="border-line border-b last:border-0">
                      <th scope="row" className="py-2 pr-3 font-normal">
                        {TABLE_LABELS[t]}
                      </th>
                      <td className="px-3 py-2 text-right tabular-nums" data-testid={`result-added-${t}`}>
                        {formatNumber(r.inserted)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.updated)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.skipped)}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{formatNumber(r.conflicts)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {result.conflicts.length ? (
            <details className="text-sm">
              <summary className="text-ink-soft cursor-pointer font-medium">
                Skipped items ({result.conflict_count})
              </summary>
              <ul className="text-muted mt-2 list-disc space-y-1 pl-5">
                {result.conflicts.slice(0, 50).map((c, i) => (
                  <li key={i}>
                    {TABLE_LABELS[c.table as keyof typeof TABLE_LABELS] ?? c.table}
                    {c.label ? ` “${c.label}”` : ''}:{' '}
                    {c.kind === 'duplicate'
                      ? 'something with the same unique value already exists'
                      : c.kind === 'missing_parent'
                        ? 'the item it belongs to is missing'
                        : c.message}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {result.created_invitations.length ? (
            <div className="text-sm">
              <h3 className="text-ink-soft mb-1 font-medium">New draft copies</h3>
              <ul className="space-y-1">
                {result.created_invitations.map((c) => (
                  <li key={c.id}>
                    <Link className="text-accent underline" to={`/admin/invitations/${c.id}/edit`}>
                      {c.title}
                    </Link>{' '}
                    <span className="text-muted">/{c.slug}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Button variant="secondary" onClick={reset} icon={<Upload className="size-4" aria-hidden />}>
            Restore another backup
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
