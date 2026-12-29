import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { envResult } from './env';

export type TypedSupabaseClient = SupabaseClient<Database>;

export interface AuthRedirectInfo {
  /** 'invite' | 'recovery' | 'signup' | 'magiclink' ... when arriving from an email link */
  type: string | null;
  /** Human-readable error from Supabase (e.g. expired link) */
  error: string | null;
}

/**
 * Supabase email links land on the app with details in the URL hash (or the
 * query string for errors). supabase-js consumes and clears the hash during
 * initialisation, so capture what we need first.
 */
export function parseAuthRedirect(hash: string, search: string): AuthRedirectInfo {
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const q = new URLSearchParams(search);
  const type = h.get('type') ?? q.get('type');
  const rawError =
    h.get('error_description') ?? q.get('error_description') ?? h.get('error') ?? q.get('error');
  return { type, error: rawError ? rawError.replace(/\+/g, ' ') : null };
}

export const initialAuthRedirect: AuthRedirectInfo =
  typeof window === 'undefined'
    ? { type: null, error: null }
    : parseAuthRedirect(window.location.hash, window.location.search);

/**
 * Single shared client. Only the PUBLIC anon key is used in the browser;
 * Row Level Security in Postgres enforces what each visitor can read/write.
 * `null` when env vars are missing - the UI shows a configuration screen.
 */
export const supabase: TypedSupabaseClient | null = envResult.ok
  ? createClient<Database>(envResult.env.VITE_SUPABASE_URL, envResult.env.VITE_SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Invite/recovery links sent by the admin API carry tokens in the URL
        // hash; implicit flow also works when the link is opened on another device.
        flowType: 'implicit',
        storageKey: 'msd-admin-auth',
      },
    })
  : null;

export function requireSupabase(): TypedSupabaseClient {
  if (!supabase) {
    throw new Error(envResult.ok ? 'Supabase client unavailable' : envResult.error);
  }
  return supabase;
}
