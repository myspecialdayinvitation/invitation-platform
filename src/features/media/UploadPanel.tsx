import { useId, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ImageUp, Loader2, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, formatBytes } from '@/lib/utils';
import { ACCEPT_ATTR, MEDIA_LIMITS } from './constants';
import type { QueueEntry } from './useUploadQueue';

const PHASE_LABEL: Record<QueueEntry['status'], string> = {
  queued: 'Waiting…',
  checking: 'Checking…',
  optimising: 'Optimising…',
  uploading: 'Uploading',
  saving: 'Saving…',
  done: 'Uploaded',
  error: 'Failed',
};

/** Drag-and-drop area + file picker (multiple files). */
export function Dropzone({
  onFiles,
  compact = false,
  multiple = true,
}: {
  onFiles: (files: File[]) => void;
  compact?: boolean;
  multiple?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
      }}
      className={cn(
        'border-line-strong bg-canvas/50 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors',
        compact ? 'px-4 py-5' : 'px-6 py-10',
        over && 'border-accent bg-accent-soft/60',
      )}
      data-testid="dropzone"
    >
      <ImageUp className="text-accent size-7" aria-hidden />
      <p className="text-ink text-sm font-medium">Drag photos or videos here</p>
      <p id={hintId} className="text-muted max-w-md text-xs">
        JPG, PNG, WebP, GIF or HEIC photos up to {Math.round(MEDIA_LIMITS.imageMaxBytes / 1048576)} MB
        (optimised to WebP, location data removed) · MP4, WebM or MOV videos up to{' '}
        {Math.round(MEDIA_LIMITS.videoMaxBytes / 1048576)} MB
      </p>
      <Button variant="secondary" size="sm" onClick={() => input.current?.click()} aria-describedby={hintId}>
        Choose files
      </Button>
      <input
        ref={input}
        type="file"
        className="sr-only"
        accept={ACCEPT_ATTR}
        multiple={multiple}
        aria-label="Choose files to upload"
        data-testid="file-input"
        onChange={(e) => {
          if (e.target.files?.length) onFiles([...e.target.files]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function UploadQueueList({
  entries,
  onRetry,
  onClear,
}: {
  entries: QueueEntry[];
  onRetry: (id: string) => void;
  onClear?: () => void;
}) {
  if (!entries.length) return null;
  const finished = entries.filter((e) => e.status === 'done' || e.status === 'error').length;
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center justify-between">
        <h3 className="text-ink text-sm font-semibold">
          Uploads ({finished}/{entries.length})
        </h3>
        {onClear && finished > 0 ? (
          <Button size="sm" variant="ghost" onClick={onClear}>
            Clear finished
          </Button>
        ) : null}
      </div>
      <ul className="space-y-2">
        {entries.map((e) => (
          <li
            key={e.id}
            className="border-line bg-surface flex items-center gap-3 rounded-xl border px-3 py-2"
            data-testid="upload-row"
            data-status={e.status}
          >
            {e.status === 'done' ? (
              <CheckCircle2 className="text-success size-5 shrink-0" aria-hidden />
            ) : e.status === 'error' ? (
              <AlertCircle className="text-danger size-5 shrink-0" aria-hidden />
            ) : (
              <Loader2 className="text-accent size-5 shrink-0 animate-spin" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-ink truncate text-sm font-medium">{e.file.name}</span>
                <span className="text-muted shrink-0 text-xs">{formatBytes(e.file.size)}</span>
              </div>
              {e.status === 'error' ? (
                <p className="text-danger text-xs" role="alert">
                  {e.error}
                </p>
              ) : (
                <div className="mt-1 flex items-center gap-2">
                  <div
                    className="bg-sunken h-1.5 flex-1 overflow-hidden rounded-full"
                    role="progressbar"
                    aria-label={`Upload progress for ${e.file.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(e.progress * 100)}
                  >
                    <div
                      className="bg-accent h-full transition-[width]"
                      style={{ width: `${e.progress * 100}%` }}
                    />
                  </div>
                  <span className="text-muted w-24 shrink-0 text-right text-xs">
                    {PHASE_LABEL[e.status]}
                    {e.status === 'uploading' ? ` ${Math.round(e.progress * 100)}%` : ''}
                  </span>
                </div>
              )}
            </div>
            {e.status === 'error' ? (
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Retry ${e.file.name}`}
                onClick={() => onRetry(e.id)}
              >
                <RotateCw className="size-4" />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
