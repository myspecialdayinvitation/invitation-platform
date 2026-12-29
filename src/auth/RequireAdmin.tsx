import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthContext';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/Feedback';

export function FullScreenLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="bg-canvas flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
      <div className="text-muted flex items-center gap-3 text-sm">
        <Loader2 className="text-accent size-5 animate-spin" aria-hidden />
        {label}
      </div>
    </div>
  );
}

/**
 * Protects admin routes: unauthenticated visitors go to the login page (and
 * come back afterwards); signed-in users without an active admin role see an
 * access-denied screen. Data access is ALSO enforced by RLS in Postgres.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullScreenLoader label="Checking your session…" />;

  if (auth.status === 'signed_out') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/admin/login" replace state={{ from }} />;
  }

  if (auth.profileLoading) return <FullScreenLoader label="Loading your account…" />;

  if (auth.profileError) {
    return (
      <div className="bg-canvas flex min-h-dvh items-center justify-center p-4">
        <ErrorState
          title="Could not load your account"
          message={auth.profileError.message}
          onRetry={auth.reloadProfile}
        />
      </div>
    );
  }

  if (!auth.isAdmin) {
    return (
      <div className="bg-canvas flex min-h-dvh items-center justify-center p-4">
        <div className="border-line bg-surface shadow-card max-w-md rounded-2xl border p-8 text-center">
          <div className="bg-danger-soft text-danger mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl">
            <ShieldAlert className="size-6" aria-hidden />
          </div>
          <h1 className="font-display text-xl font-medium">Admin access required</h1>
          <p className="text-muted mt-2 text-sm">
            You are signed in as <strong className="text-ink-soft">{auth.user?.email}</strong>, but this
            account does not have administrator access
            {auth.profile?.status === 'disabled' ? ' (the account is disabled)' : ''}.
          </p>
          <Button className="mt-6" variant="secondary" onClick={() => void auth.signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
