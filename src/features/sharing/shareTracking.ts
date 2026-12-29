import { useSyncExternalStore } from 'react';

/**
 * Remembers, on this device, when an invitation was shared (link copied,
 * native share, a "Send with" app) or its QR code was downloaded. The
 * database has no "shared" field, so the dashboard's "Next steps" uses this
 * local record to stay honest: it only ticks "Share your invitation" after a
 * share action actually happened in this browser. Clearing site data (or
 * using another device) resets it - the checklist then simply asks again.
 */
const KEY = 'msd.share-activity.v1';
const EVENT = 'msd:share-activity';

export interface ShareActivity {
  sharedAt?: string;
  qrAt?: string;
}

type Store = Record<string, ShareActivity>;

function read(): Store {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

export function recordShareActivity(slug: string, kind: 'shared' | 'qr'): void {
  if (!slug || typeof window === 'undefined') return;
  const all = read();
  const now = new Date().toISOString();
  all[slug] = { ...all[slug], ...(kind === 'shared' ? { sharedAt: now } : { qrAt: now }) };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: nothing to remember */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function getShareActivity(slug: string): ShareActivity {
  if (typeof window === 'undefined') return {};
  return read()[slug] ?? {};
}

function subscribe(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

/** Re-renders when any share activity is recorded (this tab or another). */
export function useShareActivityVersion(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(KEY) ?? '',
    () => '',
  );
}
