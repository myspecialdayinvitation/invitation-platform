import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadMedia, type MediaItem, type UploadPhase } from '@/lib/api/media';
import { toAppError } from '@/lib/errors';
import { MEDIA_LIMITS } from './constants';

export type QueueStatus = 'queued' | UploadPhase | 'done' | 'error';

export interface QueueEntry {
  id: string;
  file: File;
  status: QueueStatus;
  progress: number;
  error?: string;
  item?: MediaItem;
}

/**
 * Multi-file upload queue with limited concurrency, per-file phase and
 * progress, and per-file errors (one bad file never stops the others).
 * The ref is the source of truth (no side effects inside state updaters).
 */
export function useUploadQueue(onUploaded?: (item: MediaItem) => void) {
  const ref = useRef<QueueEntry[]>([]);
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const running = useRef(0);
  const cb = useRef(onUploaded);
  useEffect(() => {
    cb.current = onUploaded;
  }, [onUploaded]);

  const commit = useCallback((next: QueueEntry[]) => {
    ref.current = next;
    setEntries(next);
  }, []);

  const patch = useCallback(
    (id: string, p: Partial<QueueEntry>) =>
      commit(ref.current.map((e) => (e.id === id ? { ...e, ...p } : e))),
    [commit],
  );

  const pump = useCallback(() => {
    const run = (): void => {
      while (running.current < MEDIA_LIMITS.concurrency) {
        const e = ref.current.find((x) => x.status === 'queued');
        if (!e) return;
        running.current += 1;
        patch(e.id, { status: 'checking' });
        void uploadMedia(e.file, {
          onPhase: (status) => patch(e.id, { status }),
          onProgress: (progress) => patch(e.id, { progress }),
        })
          .then((item) => {
            patch(e.id, { status: 'done', progress: 1, item });
            cb.current?.(item);
          })
          .catch((err: unknown) =>
            patch(e.id, { status: 'error', error: toAppError(err, 'Upload failed.').message }),
          )
          .finally(() => {
            running.current -= 1;
            run();
          });
      }
    };
    run();
  }, [patch]);

  const add = useCallback(
    (files: FileList | File[]) => {
      const list: QueueEntry[] = [...files].map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'queued',
        progress: 0,
      }));
      if (!list.length) return;
      commit([...ref.current, ...list]);
      pump();
    },
    [commit, pump],
  );

  const retry = useCallback(
    (id: string) => {
      patch(id, { status: 'queued', progress: 0, error: undefined });
      pump();
    },
    [patch, pump],
  );

  const clearFinished = useCallback(() => {
    commit(ref.current.filter((e) => e.status !== 'done' && e.status !== 'error'));
  }, [commit]);

  const busy = entries.some((e) => e.status !== 'done' && e.status !== 'error');
  return { entries, add, retry, clearFinished, busy };
}
