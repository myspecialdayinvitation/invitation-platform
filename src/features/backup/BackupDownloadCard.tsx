import { useEffect, useId, useState } from 'react';
import { Download, FileArchive, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Feedback';
import { toAppError } from '@/lib/errors';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/utils';
import {
  backupFileName,
  estimateMediaBytes,
  mediaObjects,
  TABLE_LABELS,
  ZIP_WARN_BYTES,
  type BackupTable,
} from './format';
import { backupToJsonBlob, createBackup, createMediaZip, downloadBlob, fetchAllRows } from '@/lib/api/backup';

const LAST_BACKUP_KEY = 'msd-last-backup-at';

function readLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

function Checkbox({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        className="accent-accent mt-1 size-4 shrink-0"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(e.target.checked)}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="text-ink text-sm font-medium">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      </div>
    </div>
  );
}

/** "Download backup": full JSON export (optionally a ZIP with every media file). */
export function BackupDownloadCard() {
  const [includeAudit, setIncludeAudit] = useState(false);
  const [includeMedia, setIncludeMedia] = useState(false);
  const [estimate, setEstimate] = useState<{ files: number; bytes: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(readLastBackup);

  useEffect(() => {
    if (!includeMedia) return;
    let active = true;
    fetchAllRows('media_files', 'id, storage_bucket, storage_key, size_bytes, variants, mime_type')
      .then((rows) => {
        if (!active || !rows) return;
        const objects = mediaObjects(rows);
        setEstimate({ files: objects.length, bytes: estimateMediaBytes(objects) });
      })
      .catch(() => active && setEstimate(null));
    return () => {
      active = false;
    };
  }, [includeMedia]);

  async function download() {
    setBusy(true);
    try {
      setStatus('Reading data…');
      const backup = await createBackup({
        includeAuditLogs: includeAudit,
        onProgress: (p) =>
          setStatus(
            `Reading ${TABLE_LABELS[p.table as BackupTable].toLowerCase()} (${p.index + 1}/${p.total})` +
              (p.rows ? ` – ${formatNumber(p.rows)} rows` : '') +
              '…',
          ),
      });
      const now = new Date();
      const invitations = backup.counts?.invitations ?? 0;
      const guests = backup.counts?.guests ?? 0;
      if (includeMedia) {
        const { blob, missing, files } = await createMediaZip(backup, {
          onProgress: (p) =>
            setStatus(`Adding media files ${p.done}/${p.total} (${formatBytes(p.bytes)} so far)…`),
        });
        downloadBlob(blob, backupFileName(now, 'zip'));
        if (missing.length) {
          toast.warning(`${missing.length} media file(s) could not be downloaded and are not in the ZIP.`);
        }
        toast.success(
          `Backup downloaded: ${invitations} invitation(s), ${guests} guest(s), ${files} media file(s) (${formatBytes(blob.size)}).`,
        );
      } else {
        const blob = backupToJsonBlob(backup);
        downloadBlob(blob, backupFileName(now));
        toast.success(
          `Backup downloaded: ${invitations} invitation(s), ${guests} guest(s) (${formatBytes(blob.size)}).`,
        );
      }
      try {
        localStorage.setItem(LAST_BACKUP_KEY, now.toISOString());
      } catch {
        // private mode: not important
      }
      setLastBackup(now.toISOString());
    } catch (err) {
      toast.error(toAppError(err, 'Could not create the backup.').message);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <Card className="space-y-4 p-5" data-testid="backup-download">
      <div>
        <h2 className="flex items-center gap-2 font-medium">
          <Download className="size-4" aria-hidden /> Download backup
        </h2>
        <p className="text-muted mt-1 text-sm">
          One file with every invitation, design, guest list, RSVP and wish. Keep it somewhere safe – it
          contains guests’ personal information.
        </p>
      </div>

      <div className="space-y-3">
        <Checkbox
          label="Include media files (ZIP)"
          hint="Adds every uploaded photo, video and thumbnail. Larger and slower, but lets you rebuild the media library too."
          checked={includeMedia}
          disabled={busy}
          onChange={setIncludeMedia}
        />
        {includeMedia && estimate ? (
          <p
            className={
              estimate.bytes > ZIP_WARN_BYTES
                ? 'bg-warning-soft text-warning flex items-start gap-2 rounded-xl p-3 text-sm'
                : 'text-muted text-sm'
            }
            role={estimate.bytes > ZIP_WARN_BYTES ? 'alert' : undefined}
          >
            {estimate.bytes > ZIP_WARN_BYTES ? (
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <FileArchive className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <span>
              About {formatBytes(estimate.bytes)} for {formatNumber(estimate.files)} file(s).
              {estimate.bytes > ZIP_WARN_BYTES
                ? ' That is large: the ZIP is built in your browser’s memory, so use a computer (not a phone) with a good connection, or download the JSON backup only.'
                : ''}
            </span>
          </p>
        ) : null}
        <Checkbox
          label="Include activity log"
          hint="For your records only – the activity log is never restored."
          checked={includeAudit}
          disabled={busy}
          onChange={setIncludeAudit}
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button onClick={download} loading={busy} icon={<Download className="size-4" aria-hidden />}>
          Download backup
        </Button>
        <p className="text-muted text-sm" aria-live="polite">
          {status ??
            (lastBackup
              ? `Last downloaded on this device: ${formatDateTime(lastBackup)}`
              : 'No backup downloaded yet.')}
        </p>
      </div>
    </Card>
  );
}
