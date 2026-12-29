import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toAppError } from '@/lib/errors';

export type AutosaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'invalid';

export interface AutosaveOptions<T> {
  value: T;
  /** Persists a snapshot. Rejects on failure. */
  save: (snapshot: T) => Promise<unknown>;
  /** Returns true when the snapshot may be saved (e.g. passes validation). */
  canSave?: (snapshot: T) => boolean;
  delay?: number;
  enabled?: boolean;
}

export interface AutosaveState {
  status: AutosaveStatus;
  dirty: boolean;
  error: string | null;
  savedAt: Date | null;
  /** Save now (Save draft button, before publish/leaving). Resolves true when everything is saved. */
  flush: () => Promise<boolean>;
}

/**
 * Debounced autosave. One request in flight at a time; edits made while a
 * save is running are saved right after it. Never saves invalid snapshots.
 */
export function useAutosave<T>({
  value,
  save,
  canSave = () => true,
  delay = 1500,
  enabled = true,
}: AutosaveOptions<T>): AutosaveState {
  const serialized = JSON.stringify(value);
  const [savedJson, setSavedJson] = useState(serialized);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const latest = useRef({ value, serialized, save, canSave });
  useLayoutEffect(() => {
    latest.current = { value, serialized, save, canSave };
  });
  const inFlight = useRef<Promise<boolean> | null>(null);
  const savedRef = useRef(savedJson);

  const runSave = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) {
      await inFlight.current;
    }
    const { value: snap, serialized: json, save: doSave, canSave: ok } = latest.current;
    if (json === savedRef.current) return true;
    if (!ok(snap)) return false;
    const p = (async () => {
      setSaving(true);
      try {
        await doSave(snap);
        savedRef.current = json;
        setSavedJson(json);
        setSavedAt(new Date());
        setError(null);
        return true;
      } catch (err) {
        setError(toAppError(err, 'Could not save. Check your connection.').message);
        return false;
      } finally {
        setSaving(false);
      }
    })();
    inFlight.current = p;
    const result = await p;
    inFlight.current = null;
    // Edits that arrived during the save are picked up by the debounce effect.
    return result && latest.current.serialized === savedRef.current;
  }, []);

  useEffect(() => {
    if (!enabled || serialized === savedRef.current) return;
    const t = setTimeout(() => void runSave(), delay);
    return () => clearTimeout(t);
  }, [serialized, enabled, delay, runSave]);

  const dirty = serialized !== savedJson;
  const valid = canSave(value);
  const status: AutosaveStatus = saving
    ? 'saving'
    : dirty && !valid
      ? 'invalid'
      : error && dirty
        ? 'error'
        : dirty
          ? 'dirty'
          : 'saved';

  return { status, dirty, error, savedAt, flush: runSave };
}
