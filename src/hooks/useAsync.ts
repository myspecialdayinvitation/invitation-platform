import { useCallback, useEffect, useState, type DependencyList } from 'react';
import { toAppError, type AppError } from '@/lib/errors';

export type AsyncState<T> =
  | { status: 'loading'; data: T | undefined; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | undefined; error: AppError };

interface Settled<T> {
  key: string;
  data: T | undefined;
  error: AppError | null;
}

/**
 * Minimal data-loading hook with loading / error / success states and a
 * reload() function. Previous data stays available while reloading; stale
 * responses (after deps change or unmount) are ignored.
 * `deps` must be JSON-serialisable primitives.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: DependencyList,
): AsyncState<T> & { reload: () => void } {
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const key = JSON.stringify([...deps, nonce]);

  useEffect(() => {
    let active = true;
    fn().then(
      (data) => {
        if (active) setSettled({ key, data, error: null });
      },
      (err: unknown) => {
        if (active) setSettled((s) => ({ key, data: s?.data, error: toAppError(err) }));
      },
    );
    return () => {
      active = false;
    };
    // `key` captures deps + nonce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  let state: AsyncState<T>;
  if (!settled || settled.key !== key) state = { status: 'loading', data: settled?.data, error: null };
  else if (settled.error) state = { status: 'error', data: settled.data, error: settled.error };
  else state = { status: 'success', data: settled.data as T, error: null };
  return { ...state, reload };
}
