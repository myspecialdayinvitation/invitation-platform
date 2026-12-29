import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Tables } from '@/lib/database.types';
import type { AppError } from '@/lib/errors';

export type Profile = Pick<Tables<'profiles'>, 'id' | 'email' | 'display_name' | 'role' | 'status'>;

export type AuthStatus = 'loading' | 'signed_out' | 'signed_in';

export interface AuthState {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  /** null while loading or when the profile row could not be read */
  profile: Profile | null;
  profileLoading: boolean;
  profileError: AppError | null;
  /** True only for an active profile with role super_admin/admin. */
  isAdmin: boolean;
  /** Set after Supabase reports a PASSWORD_RECOVERY event (reset / invite link). */
  recoveryMode: boolean;
}

export interface AuthActions {
  signIn: (email: string, password: string) => Promise<{ error: AppError | null }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ error: AppError | null }>;
  updatePassword: (password: string) => Promise<{ error: AppError | null }>;
  reloadProfile: () => void;
}

export type AuthContextValue = AuthState & AuthActions;

export const ADMIN_ROLES: ReadonlyArray<Profile['role']> = ['super_admin', 'admin'];

export function computeIsAdmin(profile: Profile | null): boolean {
  return !!profile && profile.status === 'active' && ADMIN_ROLES.includes(profile.role);
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Absolute URL of an in-app route, honouring the GitHub Pages base path. */
export function appUrl(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${window.location.origin}${base}${path.startsWith('/') ? path : `/${path}`}`;
}
