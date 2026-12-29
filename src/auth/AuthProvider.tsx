import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { initialAuthRedirect, supabase } from '@/lib/supabase';
import { toAppError, type AppError } from '@/lib/errors';
import { AuthContext, appUrl, computeIsAdmin, type AuthContextValue, type Profile } from './AuthContext';

const RECOVERY_TYPES = new Set(['recovery', 'invite']);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  // Without a client there is no session to restore.
  const [initialised, setInitialised] = useState(!supabase);
  // Profile lookup result, tagged with the user it belongs to.
  const [profileState, setProfileState] = useState<{
    userId: string;
    profile: Profile | null;
    error: AppError | null;
  } | null>(null);
  const [profileNonce, setProfileNonce] = useState(0);
  const [recoveryMode, setRecoveryMode] = useState<boolean>(
    initialAuthRedirect.type !== null && RECOVERY_TYPES.has(initialAuthRedirect.type),
  );

  // Session bootstrap + subscription
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setInitialised(true);
      })
      .catch(() => {
        if (active) setInitialised(true);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // Never call other supabase methods synchronously in this callback.
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (event === 'SIGNED_OUT') setRecoveryMode(false);
      setSession(next);
      setInitialised(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id ?? null;

  // Load the profile (role) for the signed-in user
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    supabase
      .from('profiles')
      .select('id, email, display_name, role, status')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        setProfileState({
          userId,
          profile: error ? null : data,
          error: error ? toAppError(error, 'Could not load your account.') : null,
        });
      });
    return () => {
      active = false;
    };
  }, [userId, profileNonce]);

  const signIn = useCallback<AuthContextValue['signIn']>(async (email, password) => {
    if (!supabase) return { error: { message: 'The app is not configured.' } };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? toAppError(error, 'Could not sign in.') : null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfileState(null);
  }, []);

  const sendPasswordReset = useCallback<AuthContextValue['sendPasswordReset']>(async (email) => {
    if (!supabase) return { error: { message: 'The app is not configured.' } };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: appUrl('/admin/reset-password'),
    });
    return { error: error ? toAppError(error, 'Could not send the reset email.') : null };
  }, []);

  const updatePassword = useCallback<AuthContextValue['updatePassword']>(async (password) => {
    if (!supabase) return { error: { message: 'The app is not configured.' } };
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) setRecoveryMode(false);
    return { error: error ? toAppError(error, 'Could not update the password.') : null };
  }, []);

  const reloadProfile = useCallback(() => {
    setProfileState(null);
    setProfileNonce((n) => n + 1);
  }, []);

  const current = profileState && profileState.userId === userId ? profileState : null;
  const profile = current?.profile ?? null;
  const profileError = current?.error ?? null;
  const profileLoading = !!userId && !current;

  const value = useMemo<AuthContextValue>(
    () => ({
      status: !initialised ? 'loading' : session ? 'signed_in' : 'signed_out',
      session,
      user: session?.user ?? null,
      profile,
      profileLoading,
      profileError,
      isAdmin: computeIsAdmin(profile),
      recoveryMode,
      signIn,
      signOut,
      sendPasswordReset,
      updatePassword,
      reloadProfile,
    }),
    [
      initialised,
      session,
      profile,
      profileLoading,
      profileError,
      recoveryMode,
      signIn,
      signOut,
      sendPasswordReset,
      updatePassword,
      reloadProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
